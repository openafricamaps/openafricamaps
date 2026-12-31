rootProject.name = "oam-estate-server"

dependencyResolutionManagement {
    repositories {
        mavenCentral()
        // Une copie non modifiée du SDK officiel, faite avant sa publication sur Maven Central.
        maven {
            url = uri("../sdk/maven")
            content { includeGroup("io.github.openafricamaps") }
        }
    }
}
