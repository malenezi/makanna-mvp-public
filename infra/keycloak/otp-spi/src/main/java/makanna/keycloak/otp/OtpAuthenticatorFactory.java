package makanna.keycloak.otp;

import java.util.List;
import org.keycloak.Config;
import org.keycloak.authentication.Authenticator;
import org.keycloak.authentication.AuthenticatorFactory;
import org.keycloak.models.AuthenticationExecutionModel;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.KeycloakSessionFactory;
import org.keycloak.provider.ProviderConfigProperty;

/**
 * Registers the authenticator. Delivery is chosen by environment: MAKANNA_OTP_SENDER=console (default,
 * synthetic accounts only) or http with MAKANNA_OTP_HTTP_URL (development sink or the future gateway).
 */
public final class OtpAuthenticatorFactory implements AuthenticatorFactory {
  public static final String ID = "makanna-otp";
  private CodeSender sender;

  @Override
  public Authenticator create(KeycloakSession session) {
    return new OtpAuthenticator(sender);
  }

  @Override
  public void init(Config.Scope config) {
    String mode = System.getenv().getOrDefault("MAKANNA_OTP_SENDER", "console");
    sender = "http".equals(mode) ? new HttpCodeSender(System.getenv("MAKANNA_OTP_HTTP_URL")) : new ConsoleCodeSender();
  }

  @Override
  public void postInit(KeycloakSessionFactory factory) {}

  @Override
  public void close() {}

  @Override
  public String getId() {
    return ID;
  }

  @Override
  public String getDisplayType() {
    return "MAKANNA one-time code (SMS, email fallback)";
  }

  @Override
  public String getReferenceCategory() {
    return "otp";
  }

  @Override
  public boolean isConfigurable() {
    return false;
  }

  @Override
  public AuthenticationExecutionModel.Requirement[] getRequirementChoices() {
    return new AuthenticationExecutionModel.Requirement[] {
      AuthenticationExecutionModel.Requirement.REQUIRED, AuthenticationExecutionModel.Requirement.DISABLED
    };
  }

  @Override
  public boolean isUserSetupAllowed() {
    return false;
  }

  @Override
  public String getHelpText() {
    return "Identifies the user by Saudi mobile or email and verifies a 6-digit one-time code (C1.1, C1.2).";
  }

  @Override
  public List<ProviderConfigProperty> getConfigProperties() {
    return List.of();
  }
}
