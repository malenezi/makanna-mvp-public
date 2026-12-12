package makanna.keycloak.otp;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class IdentifierTest {
  @Test void parsesSaudiMobilesInCommonForms() {
    assertEquals(new Identifier(Identifier.Channel.SMS, "+966500001234"), Identifier.parse("0500001234"));
    assertEquals("+966500001234", Identifier.parse("+966 50 000 1234").value());
    assertEquals("+966500001234", Identifier.parse("00966500001234").value());
    assertNull(Identifier.parse("12345"));
  }

  @Test void parsesEmails() {
    Identifier e = Identifier.parse(" Seeker@Makanna.TEST ");
    assertEquals(Identifier.Channel.EMAIL, e.channel());
    assertEquals("seeker@makanna.test", e.value());
    assertNull(Identifier.parse("a@b"));
  }

  @Test void masksDestinations() {
    assertEquals("+966 5•••••234", Identifier.parse("0500001234").masked());
    assertEquals("s***@makanna.test", Identifier.parse("seeker@makanna.test").masked());
  }

  @Test void consoleSenderServesSyntheticAccountsOnly() {
    assertTrue(ConsoleCodeSender.synthetic(Identifier.parse("0500001234")));
    assertFalse(ConsoleCodeSender.synthetic(Identifier.parse("0551234567")));
    assertTrue(ConsoleCodeSender.synthetic(Identifier.parse("a@makanna.test")));
    assertFalse(ConsoleCodeSender.synthetic(Identifier.parse("a@gmail.com")));
  }
}
