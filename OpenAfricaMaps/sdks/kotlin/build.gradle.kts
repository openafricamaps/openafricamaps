import com.vanniktech.maven.publish.MavenPublishBaseExtension

plugins {
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.jvm) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    alias(libs.plugins.maven.publish) apply false
}

subprojects {
    group = property("GROUP") as String
    version = property("VERSION_NAME") as String

    plugins.withId("com.vanniktech.maven.publish") {
        extensions.configure<MavenPublishBaseExtension> {
            // Uploads only. The workflow release.yml runs publishAndReleaseToMavenCentral,
            // which also publishes.
            publishToMavenCentral(automaticRelease = false)
            // Maven Central wants signatures; a local copy does not.
            if (providers.gradleProperty("signingInMemoryKey").isPresent) signAllPublications()
            pom {
                name = project.name
                description = provider { project.description }
                url = "https://github.com/openafricamaps/openafricamaps"
                licenses {
                    license {
                        name = "Apache-2.0"
                        url = "https://www.apache.org/licenses/LICENSE-2.0.txt"
                    }
                }
                developers {
                    developer {
                        id = "openafricamaps"
                        name = "OpenAfricaMaps contributors"
                    }
                }
                scm {
                    url = "https://github.com/openafricamaps/openafricamaps"
                    connection = "scm:git:https://github.com/openafricamaps/openafricamaps.git"
                }
            }
        }
        // To look at what would be published: gradlew publishAllPublicationsToStagingRepository
        extensions.configure<PublishingExtension> {
            repositories.maven(rootProject.layout.buildDirectory.dir("staging")) { name = "staging" }
        }
    }
}
