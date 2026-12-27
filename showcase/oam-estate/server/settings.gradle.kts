rootProject.name = "oam-estate-server"

dependencyResolutionManagement {
    repositories {
        mavenCentral()
        // Le SDK officiel, pas encore publié sur Maven Central : une copie non modifiée est dans ce dossier.
        maven {
            url = uri("../sdk/maven")
            content { includeGroup("io.github.openafricamaps") }
        }
    }
}
