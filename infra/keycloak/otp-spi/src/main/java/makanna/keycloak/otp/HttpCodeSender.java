package makanna.keycloak.otp;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Posts the code to a configured HTTP gateway. In development and CI this is a local sink for synthetic
 * accounts; a licensed in-Kingdom SMS provider will sit behind the same gateway later (M14 port).
 */
public final class HttpCodeSender implements CodeSender {
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
  private final URI url;

  public HttpCodeSender(String url) {
    this.url = URI.create(url);
  }

  @Override
  public void send(Identifier to, String code, String locale) throws Exception {
    String body = "{\"channel\":\"" + to.channel().name().toLowerCase() + "\",\"to\":\"" + to.value()
        + "\",\"code\":\"" + code + "\",\"locale\":\"" + (locale == null ? "ar" : locale) + "\"}";
    HttpRequest req = HttpRequest.newBuilder(url).timeout(Duration.ofSeconds(10))
        .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(body)).build();
    HttpResponse<Void> res = http.send(req, HttpResponse.BodyHandlers.discarding());
    if (res.statusCode() >= 300) throw new IllegalStateException("code gateway returned " + res.statusCode());
  }
}
