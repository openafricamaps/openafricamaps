pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode = RepositoriesMode.FAIL_ON_PROJECT_REPOS
    repositories {
        // Le SDK OpenAfricaMaps n'est pas encore sur Maven Central : c'est le paquet officiel, tel quel.
        exclusiveContent {
            forRepository { maven("../sdk/maven") }
            filter { includeGroup("io.github.openafricamaps") }
        }
        google()
        mavenCentral()
    }
}

rootProject.name = "oam-estate-android"
include(":app")
