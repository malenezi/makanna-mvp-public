package makanna.keycloak.otp;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** A sign-in identifier: a Saudi mobile (SMS) or an email address (email fallback, C1.2). Same rules as core-api. */
public record Identifier(Channel channel, String value) {
  public enum Channel { SMS, EMAIL }

  private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
  private static final Pattern SAUDI_MOBILE = Pattern.compile("^(?:\\+966|00966|0)(5\\d{8})$");

  public static Identifier parse(String raw) {
    if (raw == null) return null;
    String v = raw.trim();
    if (v.contains("@")) return EMAIL.matcher(v).matches() ? new Identifier(Channel.EMAIL, v.toLowerCase(Locale.ROOT)) : null;
    Matcher m = SAUDI_MOBILE.matcher(v.replaceAll("[\\s-]", ""));
    return m.matches() ? new Identifier(Channel.SMS, "+966" + m.group(1)) : null;
  }

  /** Masked for display: the user sees where the code went without the page repeating the full contact. */
  public String masked() {
    if (channel == Channel.EMAIL) {
      int at = value.indexOf('@');
      return value.charAt(0) + "***" + value.substring(at);
    }
    return "+966 5•••••" + value.substring(value.length() - 3);
  }
}
