package makanna.keycloak.otp;

/** Delivers a one-time code. SMS and email providers are not chosen yet; adapters sit behind this port. */
public interface CodeSender {
  void send(Identifier to, String code, String locale) throws Exception;
}
