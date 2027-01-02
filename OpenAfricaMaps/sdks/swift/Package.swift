// swift-tools-version: 6.2
import PackageDescription

let package = Package(
  name: "OpenAfricaMaps",
  // iOS 15.5 is what MapLibre Native 7 asks for.
  platforms: [.iOS("15.5"), .macOS(.v12)],
  products: [
    .library(name: "OpenAfricaMaps", targets: ["OpenAfricaMaps"]),
    .library(name: "OpenAfricaMapsOffline", targets: ["OpenAfricaMapsOffline"]),
  ],
  targets: [
    .target(name: "OpenAfricaMaps"),
    .testTarget(
      name: "OpenAfricaMapsTests", dependencies: ["OpenAfricaMaps"], exclude: ["Fixtures"]),
    .testTarget(
      name: "OpenAfricaMapsOfflineTests",
      dependencies: ["OpenAfricaMaps", "OpenAfricaMapsOffline"]
    ),
  ],
  swiftLanguageModes: [.v6]
)

// Apple systems bring SQLite and SHA-256. Elsewhere, a system library and
// swift-crypto replace them, for the offline library only.
// The packages are in lists, not in append(…): Dependabot would read the
// bracket that closes it as a part of the version.
#if os(macOS)
  package.targets.append(.target(name: "OpenAfricaMapsOffline", dependencies: ["OpenAfricaMaps"]))

  package.products.append(.library(name: "OpenAfricaMapsUI", targets: ["OpenAfricaMapsUI"]))
  package.dependencies += [
    .package(url: "https://github.com/maplibre/maplibre-gl-native-distribution", from: "7.1.0")
  ]
  package.targets.append(
    .target(
      name: "OpenAfricaMapsUI",
      dependencies: [
        "OpenAfricaMaps",
        .product(
          name: "MapLibre",
          package: "maplibre-gl-native-distribution",
          condition: .when(platforms: [.iOS])
        ),
      ]
    )
  )
#else
  package.dependencies += [
    .package(url: "https://github.com/apple/swift-crypto", from: "5.0.0")
  ]
  package.targets += [
    .systemLibrary(
      name: "CSQLite",
      pkgConfig: "sqlite3",
      providers: [.apt(["libsqlite3-dev"]), .yum(["sqlite-devel"])]
    ),
    .target(
      name: "OpenAfricaMapsOffline",
      dependencies: [
        "OpenAfricaMaps",
        "CSQLite",
        .product(name: "Crypto", package: "swift-crypto"),
      ]
    ),
  ]
#endif
