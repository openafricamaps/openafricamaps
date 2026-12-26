import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.maven.publish)
}

description = "OpenAfricaMaps for Kotlin: the whole API and turn-by-turn navigation, on Android and on a server"

kotlin {
    explicitApi()
    compilerOptions {
        jvmTarget = JvmTarget.JVM_11
        freeCompilerArgs.add("-Xjdk-release=11")
        allWarningsAsErrors = true
    }
}

java {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
}

dependencies {
    api(libs.coroutines.core)
    api(libs.serialization.json)
    api(libs.okhttp)

    testImplementation(libs.kotlin.test.junit)
    testImplementation(libs.coroutines.test)
    testImplementation(libs.okhttp.mockwebserver)
}

val sdkSource = rootProject.layout.projectDirectory.file("../sdk/src/client.ts")
val drives = rootProject.layout.projectDirectory.file("../flutter/test/fixtures/navigation_drives.json")

tasks.test {
    inputs.file(sdkSource).withPathSensitivity(PathSensitivity.NONE)
    inputs.file(drives).withPathSensitivity(PathSensitivity.NONE)
    systemProperty("oam.client.ts", sdkSource.asFile.path)
    systemProperty("oam.drives", drives.asFile.path)
    // The live tests read a running service: their result is never reused.
    val live = providers.environmentVariable("OAM_URL").isPresent
    outputs.upToDateWhen { !live }
    outputs.cacheIf { !live }
}
