package makanna.keycloak.otp;

import jakarta.ws.rs.core.MultivaluedMap;
import jakarta.ws.rs.core.Response;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import org.jboss.logging.Logger;
import org.keycloak.authentication.AuthenticationFlowContext;
import org.keycloak.authentication.AuthenticationFlowError;
import org.keycloak.authentication.Authenticator;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.RealmModel;
import org.keycloak.models.UserModel;
import org.keycloak.sessions.AuthenticationSessionModel;

/**
 * Sign-in with a one-time code sent by SMS, or by email as the fallback (C1.1, C1.2). There is no open
 * registration: unknown identifiers get the same screens and no code, so accounts cannot be enumerated.
 * The lockout is stored on the user, so starting a new session does not reset it.
 */
public final class OtpAuthenticator implements Authenticator {
  private static final Logger LOG = Logger.getLogger(OtpAuthenticator.class);
  static final String NOTE_STATE = "makanna.otp.state";
  static final String NOTE_USER = "makanna.otp.user";
  static final String NOTE_TARGET = "makanna.otp.target";
  static final String ATTR_LOCKED_UNTIL = "makanna_otp_locked_until";
  static final String FORM_IDENTIFY = "makanna-otp-identify.ftl";
  static final String FORM_CODE = "makanna-otp-code.ftl";

  private final OtpRules rules;
  private final CodeSender sender;

  public OtpAuthenticator(CodeSender sender) {
    this(new OtpRules(Clock.systemUTC(), new SecureRandom()), sender);
  }

  OtpAuthenticator(OtpRules rules, CodeSender sender) {
    this.rules = rules;
    this.sender = sender;
  }

  @Override
  public void authenticate(AuthenticationFlowContext ctx) {
    ctx.challenge(ctx.form().createForm(FORM_IDENTIFY));
  }

  @Override
  public void action(AuthenticationFlowContext ctx) {
    MultivaluedMap<String, String> form = ctx.getHttpRequest().getDecodedFormParameters();
    String step = form.getFirst("step");
    if ("verify".equals(step)) verify(ctx, form.getFirst("code"));
    else if ("resend".equals(step)) send(ctx, target(ctx), false);
    else if ("email".equals(step)) switchToEmail(ctx);
    else identify(ctx, form.getFirst("identifier"));
  }

  private void identify(AuthenticationFlowContext ctx, String raw) {
    Identifier id = Identifier.parse(raw);
    if (id == null) {
      ctx.challenge(ctx.form().setError("makannaOtpInvalidIdentifier").createForm(FORM_IDENTIFY));
      return;
    }
    UserModel user = find(ctx.getSession(), ctx.getRealm(), id);
    AuthenticationSessionModel as = ctx.getAuthenticationSession();
    as.setAuthNote(NOTE_USER, user == null ? "" : user.getId());
    as.setAuthNote(NOTE_TARGET, id.channel().name() + ":" + id.value());
    as.removeAuthNote(NOTE_STATE);
    send(ctx, id, true);
  }

  private void switchToEmail(AuthenticationFlowContext ctx) {
    UserModel user = user(ctx);
    if (user != null && user.getEmail() != null && !user.getEmail().isBlank()) {
      Identifier email = new Identifier(Identifier.Channel.EMAIL, user.getEmail().toLowerCase());
      ctx.getAuthenticationSession().setAuthNote(NOTE_TARGET, "EMAIL:" + email.value());
      send(ctx, email, false);
      return;
    }
    // No email on file: same answer as for a sent code, without revealing whether an account exists.
    ctx.challenge(codeForm(ctx, target(ctx)).setInfo("makannaOtpEmailSent").createForm(FORM_CODE));
  }

  private void send(AuthenticationFlowContext ctx, Identifier to, boolean first) {
    if (to == null) {
      ctx.challenge(ctx.form().createForm(FORM_IDENTIFY));
      return;
    }
    UserModel user = user(ctx);
    OtpState prev = OtpState.parse(ctx.getAuthenticationSession().getAuthNote(NOTE_STATE));
    OtpRules.Issue issue = rules.issue(prev, lockedUntil(user));
    switch (issue) {
      case OtpRules.TooSoon t -> ctx.challenge(codeForm(ctx, to)
          .setError("makannaOtpResendTooSoon", String.valueOf(t.secondsLeft())).createForm(FORM_CODE));
      case OtpRules.Locked l -> ctx.challenge(codeForm(ctx, to)
          .setError("makannaOtpLocked").createForm(FORM_CODE));
      case OtpRules.Issued i -> {
        ctx.getAuthenticationSession().setAuthNote(NOTE_STATE, i.state().serialize());
        if (user != null) {
          try {
            sender.send(to, i.code(), ctx.getSession().getContext().resolveLocale(user).toLanguageTag());
          } catch (Exception e) {
            LOG.warnf("makanna-otp delivery failed on %s: %s", to.channel(), e.getMessage());
            ctx.challenge(codeForm(ctx, to).setError("makannaOtpDeliveryFailed").createForm(FORM_CODE));
            return;
          }
        }
        ctx.challenge(codeForm(ctx, to).setInfo(first ? "makannaOtpSent" : "makannaOtpResent").createForm(FORM_CODE));
      }
    }
  }

  private void verify(AuthenticationFlowContext ctx, String code) {
    AuthenticationSessionModel as = ctx.getAuthenticationSession();
    UserModel user = user(ctx);
    OtpState state = OtpState.parse(as.getAuthNote(NOTE_STATE));
    OtpRules.Verdict v = rules.verify(state, code, lockedUntil(user));
    Identifier to = target(ctx);
    switch (v) {
      case OtpRules.Accepted a -> {
        if (user == null || !user.isEnabled()) {
          // Unknown or disabled account: indistinguishable from a wrong code.
          ctx.failureChallenge(AuthenticationFlowError.INVALID_CREDENTIALS,
              codeForm(ctx, to).setError("makannaOtpWrong").createForm(FORM_CODE));
          return;
        }
        as.removeAuthNote(NOTE_STATE);
        user.removeAttribute(ATTR_LOCKED_UNTIL);
        ctx.setUser(user);
        ctx.success();
      }
      case OtpRules.Wrong w -> {
        as.setAuthNote(NOTE_STATE, w.state().serialize());
        ctx.failureChallenge(AuthenticationFlowError.INVALID_CREDENTIALS, codeForm(ctx, to)
            .setError("makannaOtpWrongLeft", String.valueOf(w.attemptsLeft())).createForm(FORM_CODE));
      }
      case OtpRules.Expired e -> ctx.failureChallenge(AuthenticationFlowError.EXPIRED_CODE,
          codeForm(ctx, to).setError("makannaOtpExpired").createForm(FORM_CODE));
      case OtpRules.LockedOut l -> {
        if (user != null) user.setSingleAttribute(ATTR_LOCKED_UNTIL, String.valueOf(l.lockedUntil().getEpochSecond()));
        as.removeAuthNote(NOTE_STATE);
        ctx.failureChallenge(AuthenticationFlowError.USER_TEMPORARILY_DISABLED,
            codeForm(ctx, to).setError("makannaOtpLocked").createForm(FORM_CODE));
      }
    }
  }

  private org.keycloak.forms.login.LoginFormsProvider codeForm(AuthenticationFlowContext ctx, Identifier to) {
    return ctx.form()
        .setAttribute("otpTarget", to == null ? "" : to.masked())
        .setAttribute("otpChannel", to == null ? "SMS" : to.channel().name());
  }

  private static UserModel find(KeycloakSession session, RealmModel realm, Identifier id) {
    return id.channel() == Identifier.Channel.EMAIL
        ? session.users().getUserByEmail(realm, id.value())
        : session.users().getUserByUsername(realm, id.value());
  }

  private static UserModel user(AuthenticationFlowContext ctx) {
    String uid = ctx.getAuthenticationSession().getAuthNote(NOTE_USER);
    return uid == null || uid.isEmpty() ? null : ctx.getSession().users().getUserById(ctx.getRealm(), uid);
  }

  private static Identifier target(AuthenticationFlowContext ctx) {
    String t = ctx.getAuthenticationSession().getAuthNote(NOTE_TARGET);
    if (t == null) return null;
    int i = t.indexOf(':');
    return new Identifier(Identifier.Channel.valueOf(t.substring(0, i)), t.substring(i + 1));
  }

  private static Instant lockedUntil(UserModel user) {
    if (user == null) return null;
    String v = user.getFirstAttribute(ATTR_LOCKED_UNTIL);
    return v == null ? null : Instant.ofEpochSecond(Long.parseLong(v));
  }

  @Override
  public boolean requiresUser() {
    return false;
  }

  @Override
  public boolean configuredFor(KeycloakSession session, RealmModel realm, UserModel user) {
    return true;
  }

  @Override
  public void setRequiredActions(KeycloakSession session, RealmModel realm, UserModel user) {}

  @Override
  public void close() {}
}
