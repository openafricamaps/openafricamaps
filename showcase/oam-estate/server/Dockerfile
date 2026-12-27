# Contexte : la racine d'OAM-Estate (sdk/ est à côté de server/).
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app/server
COPY sdk/maven /app/sdk/maven
COPY server/gradlew server/settings.gradle.kts server/build.gradle.kts server/gradle.properties server/gradle.lockfile server/settings-gradle.lockfile ./
COPY server/gradle ./gradle
# Le cache garde ce qui est déjà téléchargé : sur une ligne lente, on reprend.
RUN --mount=type=cache,id=estate-gradle,target=/root/.gradle sh ./gradlew dependencies --configuration runtimeClasspath -q --no-daemon --no-configuration-cache
COPY server/src ./src
RUN --mount=type=cache,id=estate-gradle,target=/root/.gradle sh ./gradlew installDist -q --no-daemon --no-configuration-cache

FROM eclipse-temurin:21-jre
ENV ESTATE_ENV=production HOST=0.0.0.0 PORT=4500 FILES_DIR=/data/photos JAVA_OPTS="-XX:MaxRAMPercentage=60"
WORKDIR /app
RUN useradd --system --uid 10001 estate && install -d -o estate /data /data/photos
COPY --from=build /app/server/build/install/oam-estate-server ./
USER estate
VOLUME /data
EXPOSE 4500
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s CMD wget -qO- http://127.0.0.1:4500/health >/dev/null || exit 1
ENTRYPOINT ["bin/oam-estate-server"]
