package makanna.keycloak.otp;

import static org.junit.jupiter.api.Assertions.*;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

/** Time-travel tests for every C1.1 rule. */
class OtpRulesTest {
  static final class MovableClock extends Clock {
    Instant now = Instant.parse("2026-12-11T08:00:00Z");
    void advance(Duration d) { now = now.plus(d); }
    @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
    @Override public Clock withZone(java.time.ZoneId z) { return this; }
    @Override public Instant instant() { return now; }
  }

  final MovableClock clock = new MovableClock();
  final OtpRules rules = new OtpRules(clock, new SecureRandom());

  OtpRules.Issued issue(OtpState prev) {
    return assertInstanceOf(OtpRules.Issued.class, rules.issue(prev, null));
  }

  @Test void codeHasSixDigitsAndOnlyItsHashIsKept() {
    OtpRules.Issued i = issue(null);
    assertTrue(i.code().matches("\\d{6}"));
    assertFalse(i.state().serialize().contains(i.code()));
  }

  @Test void correctCodeIsAcceptedWithinFiveMinutes() {
    OtpRules.Issued i = issue(null);
    clock.advance(Duration.ofMinutes(5));
    assertInstanceOf(OtpRules.Accepted.class, rules.verify(i.state(), i.code(), null));
  }

  @Test void codeExpiresAfterFiveMinutes() {
    OtpRules.Issued i = issue(null);
    clock.advance(Duration.ofMinutes(5).plusSeconds(1));
    assertInstanceOf(OtpRules.Expired.class, rules.verify(i.state(), i.code(), null));
  }

  @Test void fifthWrongAttemptLocksForFifteenMinutes() {
    OtpRules.Issued i = issue(null);
    OtpState s = i.state();
    for (int n = 1; n <= 4; n++) {
      OtpRules.Wrong w = assertInstanceOf(OtpRules.Wrong.class, rules.verify(s, "000000".equals(i.code()) ? "111111" : "000000", null));
      assertEquals(5 - n, w.attemptsLeft());
      s = w.state();
    }
    OtpRules.LockedOut lock = assertInstanceOf(OtpRules.LockedOut.class, rules.verify(s, "999999".equals(i.code()) ? "888888" : "999999", null));
    assertEquals(clock.now.plus(Duration.ofMinutes(15)), lock.lockedUntil());
  }

  @Test void lockRefusesCorrectCodesAndNewCodesUntilItEnds() {
    Instant until = clock.now.plus(Duration.ofMinutes(15));
    OtpRules.Issued i = issue(null);
    assertInstanceOf(OtpRules.LockedOut.class, rules.verify(i.state(), i.code(), until));
    assertInstanceOf(OtpRules.Locked.class, rules.issue(null, until));
    clock.advance(Duration.ofMinutes(14).plusSeconds(59));
    assertInstanceOf(OtpRules.Locked.class, rules.issue(null, until));
    clock.advance(Duration.ofSeconds(1));
    assertInstanceOf(OtpRules.Issued.class, rules.issue(null, until));
  }

  @Test void resendWaitsSixtySeconds() {
    OtpRules.Issued first = issue(null);
    clock.advance(Duration.ofSeconds(59));
    OtpRules.TooSoon t = assertInstanceOf(OtpRules.TooSoon.class, rules.issue(first.state(), null));
    assertTrue(t.secondsLeft() >= 1 && t.secondsLeft() <= 2);
    clock.advance(Duration.ofSeconds(1));
    OtpRules.Issued second = issue(first.state());
    assertInstanceOf(OtpRules.Expired.class, rules.verify(null, first.code(), null));
    assertInstanceOf(OtpRules.Accepted.class, rules.verify(second.state(), second.code(), null));
  }

  @Test void resendDoesNotResetTheAttemptCounter() {
    OtpRules.Issued i = issue(null);
    OtpState s = rules.verify(i.state(), "abc", null) instanceof OtpRules.Wrong w ? w.state() : fail();
    clock.advance(Duration.ofSeconds(60));
    OtpRules.Issued again = issue(s);
    assertEquals(1, again.state().attempts());
  }

  @Test void oldCodeIsInvalidAfterResend() {
    OtpRules.Issued first = issue(null);
    clock.advance(Duration.ofSeconds(60));
    OtpRules.Issued second = issue(first.state());
    if (!first.code().equals(second.code())) {
      assertInstanceOf(OtpRules.Wrong.class, rules.verify(second.state(), first.code(), null));
    }
  }

  @Test void malformedInputCountsAsAWrongAttempt() {
    OtpRules.Issued i = issue(null);
    assertInstanceOf(OtpRules.Wrong.class, rules.verify(i.state(), "12 34", null));
    assertInstanceOf(OtpRules.Wrong.class, rules.verify(i.state(), null, null));
  }

  @Test void stateRoundTrips() {
    OtpState s = issue(null).state();
    assertEquals(s, OtpState.parse(s.serialize()));
    assertNull(OtpState.parse("garbage"));
  }
}
