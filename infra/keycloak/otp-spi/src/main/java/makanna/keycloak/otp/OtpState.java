package makanna.keycloak.otp;

import java.time.Instant;

/** Stored in authentication-session notes: never the code itself. */
public record OtpState(String codeHash, String salt, Instant issuedAt, Instant sentAt, int attempts) {
  public OtpState withAttempts(int n) {
    return new OtpState(codeHash, salt, issuedAt, sentAt, n);
  }

  public String serialize() {
    return codeHash + "|" + salt + "|" + issuedAt.toEpochMilli() + "|" + sentAt.toEpochMilli() + "|" + attempts;
  }

  public static OtpState parse(String s) {
    if (s == null || s.isEmpty()) return null;
    String[] p = s.split("\\|");
    if (p.length != 5) return null;
    return new OtpState(p[0], p[1], Instant.ofEpochMilli(Long.parseLong(p[2])),
        Instant.ofEpochMilli(Long.parseLong(p[3])), Integer.parseInt(p[4]));
  }
}
