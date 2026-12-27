plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.serialization)
    application
}

group = "org.openafricamaps"
version = "1.0.0"

kotlin {
    jvmToolchain(21)
    compilerOptions { allWarningsAsErrors = true }
}

application { mainClass = "org.openafricamaps.estate.MainKt" }

dependencies {
    implementation(libs.bundles.ktor.server)
    implementation(libs.openafricamaps)
    implementation(libs.flyway.postgres)
    implementation(libs.hikari)
    implementation(libs.postgres)
    implementation(libs.logback)

    testImplementation(libs.kotlin.test)
    testImplementation(libs.ktor.server.test)
}

dependencyLocking { lockAllConfigurations() }

tasks.named<JavaExec>("run") {
    // `./gradlew run --args=demo` lit le .env de ce dossier.
    workingDir = projectDir
}

tasks.test {
    useJUnitPlatform { if (!project.hasProperty("live")) excludeTags("live") }
    // Un test qui dépend de la base change même quand le code ne change pas.
    outputs.upToDateWhen { false }
    systemProperty("java.awt.headless", "true")
    testLogging { events("failed"); exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }
}
