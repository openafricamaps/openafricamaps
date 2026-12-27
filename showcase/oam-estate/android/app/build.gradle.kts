plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

fun setting(name: String): String = providers.gradleProperty(name).getOrElse("")

android {
    namespace = "org.openafricamaps.estate"
    compileSdk = 36

    defaultConfig {
        applicationId = "org.openafricamaps.estate"
        minSdk = 23
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "API_URL", "\"${setting("estate.api")}\"")
        buildConfigField("String", "MAPS_URL", "\"${setting("estate.maps")}\"")
        buildConfigField("String", "MAPS_KEY", "\"${setting("estate.mapsKey")}\"")
    }

    signingConfigs {
        // Sans clé, `assembleRelease` donne un APK non signé, impossible à installer par erreur.
        val store = providers.environmentVariable("ESTATE_KEYSTORE").orNull
        if (store != null) {
            create("release") {
                storeFile = file(store)
                storePassword = providers.environmentVariable("ESTATE_KEYSTORE_PASSWORD").get()
                keyAlias = providers.environmentVariable("ESTATE_KEY_ALIAS").get()
                keyPassword = providers.environmentVariable("ESTATE_KEY_PASSWORD").get()
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("release")
        }
    }

    // Un APK par processeur : le moteur de la carte pèse environ 10 Mo pour chacun.
    splits.abi {
        isEnable = true
        reset()
        include("armeabi-v7a", "arm64-v8a", "x86_64")
        isUniversalApk = false
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // Les textes sont en français seulement.
    androidResources.localeFilters += "fr"

    testOptions.unitTests {
        isIncludeAndroidResources = true
        all { test ->
            test.maxHeapSize = "1500m"
            test.systemProperty("robolectric.graphicsMode", "NATIVE")
            // Les écrans dessinés par les tests, à regarder : ./gradlew test -Pshots=dossier
            providers.gradleProperty("shots").orNull?.let { test.systemProperty("shots", it) }
            providers.gradleProperty("live").orNull?.let { test.systemProperty("live", it) }
        }
    }

    lint {
        abortOnError = true
        warningsAsErrors = true
        // Une bibliothèque plus récente ne doit pas casser un ancien commit.
        disable += listOf("GradleDependency", "NewerVersionAvailable", "AndroidGradlePluginVersion", "OldTargetApi")
    }

    packaging.resources.excludes += setOf("/META-INF/{AL2.0,LGPL2.1}", "DebugProbesKt.bin")
}

kotlin.compilerOptions { allWarningsAsErrors = true }

// Ce qui entre dans l'application et dans ses tests, figé dans app/gradle.lockfile.
//   ./gradlew :app:lock --write-locks    après un changement de version
val shipped = listOf("debugRuntimeClasspath", "releaseRuntimeClasspath", "debugUnitTestRuntimeClasspath")
configurations.matching { it.name in shipped }.configureEach { resolutionStrategy.activateDependencyLocking() }
tasks.register("lock") {
    val graphs = shipped.map { name -> configurations.named(name).flatMap { it.incoming.resolutionResult.rootComponent } }
    doLast { graphs.forEach { it.get() } }
}

dependencies {
    implementation(libs.openafricamaps)
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.foundation)
    implementation(libs.compose.material3)
    implementation(libs.activity.compose)
    implementation(libs.navigation.compose)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.coroutines.android)
    implementation(libs.serialization.json)
    implementation(libs.okhttp)
    implementation(libs.coil.compose)
    implementation(libs.coil.network)
    implementation(libs.exifinterface)

    testImplementation(libs.kotlin.test.junit)
    testImplementation(libs.okhttp.mockwebserver)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.junit)
    testImplementation(libs.compose.ui.test.junit4)
    debugImplementation(libs.compose.ui.test.manifest)
}
