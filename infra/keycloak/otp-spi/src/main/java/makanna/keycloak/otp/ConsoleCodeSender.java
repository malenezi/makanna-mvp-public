package makanna.keycloak.otp;

import org.jboss.logging.Logger;

/**
 * Local development only: writes the code to the Keycloak log with the destination masked. Refuses
 * destinations outside the synthetic ranges, so it can never print a code meant for a real person.
 */
public final class ConsoleCodeSender implements CodeSender {
  private static final Logger LOG = Logger.getLogger(ConsoleCodeSender.class);

  static boolean synthetic(Identifier to) {
    return to.channel() == Identifier.Channel.EMAIL
        ? to.value().endsWith(".test") || to.value().endsWith(".invalid")
        : to.value().startsWith("+96650000");
  }

  @Override
  public void send(Identifier to, String code, String locale) {
    if (!synthetic(to)) throw new IllegalStateException("console sender serves synthetic accounts only");
    LOG.infof("makanna-otp dev code for %s: %s", to.masked(), code);
  }
}
