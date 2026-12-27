// swift-tools-version: 6.2
import PackageDescription

// Tout ce que l'application iOS sait faire sans écran : ce paquet se teste sur Linux.
let package = Package(
  name: "EstateKit",
  platforms: [.iOS(.v17), .macOS(.v14)],
  products: [.library(name: "EstateKit", targets: ["EstateKit"])],
  dependencies: [.package(path: "../../sdk/swift")],
  targets: [
    .target(name: "EstateKit", dependencies: [.product(name: "OpenAfricaMaps", package: "swift")]),
    .testTarget(name: "EstateKitTests", dependencies: ["EstateKit"]),
  ],
  swiftLanguageModes: [.v6]
)
