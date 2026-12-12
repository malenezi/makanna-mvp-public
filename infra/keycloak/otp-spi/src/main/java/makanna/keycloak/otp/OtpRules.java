package makanna.keycloak.otp;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;

/**
 * One-time code rules from the RFP (C1.1): 6 digits, valid at most 5 minutes, 5 wrong attempts lock the
 * account for 15 minutes, a new code at most once every 60 seconds. Pure and clock-driven, so every rule is
 * covered by time-travel tests. Only a salted hash of the code is kept.
 */
public final class OtpRules {
  public static final int DIGITS = 6;
  public static final Duration VALIDITY = Duration.ofMinutes(5);
  public static final int MAX_ATTEMPTS = 5;
  public static final Duration LOCKOUT = Duration.ofMinutes(15);
  public static final Duration RESEND_INTERVAL = Duration.ofSeconds(60);

  private final Clock clock;
  private final SecureRandom random;

  public OtpRules(Clock clock, SecureRandom random) {
    this.clock = clock;
    this.random = random;
  }

  public sealed interface Issue permits Issued, TooSoon, Locked {}
  public record Issued(String code, OtpState state) implements Issue {}
  public record TooSoon(long secondsLeft) implements Issue {}
  public record Locked(long secondsLeft) implements Issue {}

  public sealed interface Verdict permits Accepted, Wrong, Expired, LockedOut {}
  public record Accepted() implements Verdict {}
  public record Wrong(int attemptsLeft, OtpState state) implements Verdict {}
  public record Expired() implements Verdict {}
  /** lockedUntil is set when this attempt caused the lockout, or the existing lock otherwise. */
  public record LockedOut(Instant lockedUntil) implements Verdict {}

  /** Issues a new code unless the account is locked or the previous code was sent less than 60 s ago. */
  public Issue issue(OtpState previous, Instant lockedUntil) {
    Instant now = clock.instant();
    if (lockedUntil != null && now.isBefore(lockedUntil)) {
      return new Locked(Duration.between(now, lockedUntil).toSeconds() + 1);
    }
    if (previous != null) {
      Instant next = previous.sentAt().plus(RESEND_INTERVAL);
      if (now.isBefore(next)) return new TooSoon(Duration.between(now, next).toSeconds() + 1);
    }
    int n = random.nextInt(1_000_000);
    String code = String.format("%06d", n);
    byte[] saltBytes = new byte[16];
    random.nextBytes(saltBytes);
    String salt = HexFormat.of().formatHex(saltBytes);
    // Attempts carry over a resend, so resending cannot be used to get more than 5 guesses.
    int attempts = previous == null ? 0 : previous.attempts();
    return new Issued(code, new OtpState(hash(code, salt), salt, now, now, attempts));
  }

  public Verdict verify(OtpState state, String input, Instant lockedUntil) {
    Instant now = clock.instant();
    if (lockedUntil != null && now.isBefore(lockedUntil)) return new LockedOut(lockedUntil);
    if (state == null) return new Expired();
    if (now.isAfter(state.issuedAt().plus(VALIDITY))) return new Expired();
    String candidate = input == null ? "" : input.trim();
    boolean shapeOk = candidate.matches("\\d{" + DIGITS + "}");
    if (shapeOk && MessageDigest.isEqual(
        hash(candidate, state.salt()).getBytes(StandardCharsets.US_ASCII),
        state.codeHash().getBytes(StandardCharsets.US_ASCII))) {
      return new Accepted();
    }
    int attempts = state.attempts() + 1;
    if (attempts >= MAX_ATTEMPTS) return new LockedOut(now.plus(LOCKOUT));
    return new Wrong(MAX_ATTEMPTS - attempts, state.withAttempts(attempts));
  }

  static String hash(String code, String salt) {
    try {
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      return HexFormat.of().formatHex(md.digest((salt + ":" + code).getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
