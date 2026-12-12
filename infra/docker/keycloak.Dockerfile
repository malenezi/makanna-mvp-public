# Keycloak with the MAKANNA realm, Arabic theme and one-time-code extension (T-03-01…T-03-04, ADR-004).
# Same image for local, CI and portable staging. No credentials are baked in.
ARG KEYCLOAK_IMAGE=quay.io/keycloak/keycloak:26.0.8
FROM maven:3.9-eclipse-temurin-21 AS spi
WORKDIR /src
# Optional build secret "build_ca" (one PEM certificate) for build hosts behind a TLS-inspecting proxy;
# trusted only inside this build stage, never in the final image. Unused in CI.
RUN --mount=type=secret,id=build_ca,required=false \
    if [ -s /run/secrets/build_ca ]; then keytool -importcert -noprompt -cacerts -storepass changeit -alias build-ca -file /run/secrets/build_ca; fi
COPY infra/keycloak/otp-spi/pom.xml .
RUN mvn -B -q dependency:go-offline
COPY infra/keycloak/otp-spi/src ./src
RUN mvn -B -q package

FROM ${KEYCLOAK_IMAGE}
COPY --from=spi /src/target/makanna-keycloak-otp-0.1.0.jar /opt/keycloak/providers/
COPY infra/keycloak/themes/makanna /opt/keycloak/themes/makanna
COPY packages/ui/fonts/*.woff2 /opt/keycloak/themes/makanna/login/resources/fonts/
COPY infra/keycloak/realm-makanna.json /opt/keycloak/data/import/realm-makanna.json
