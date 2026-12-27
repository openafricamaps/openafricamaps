import Foundation
import OpenAfricaMaps

/// Ce qu'on apprend d'un point.
public struct Described: Hashable, Sendable {
  public var locality: String?
  public var address: String
  public init(locality: String?, address: String) {
    self.locality = locality
    self.address = address
  }
}

/// Les questions que le téléphone pose directement à OpenAfricaMaps, avec la clé publique.
public protocol Guide: Sendable {
  /// Nil si la carte ne répond pas : la position suffit, le quartier viendra du serveur.
  func describe(_ point: Point) async -> Described?
}

public struct OamGuide: Guide {
  private let client: OamClient
  public init(client: OamClient) { self.client = client }

  public func describe(_ point: Point) async -> Described? {
    guard let found = try? await client.reverse(LatLng(point.latitude, point.longitude), lang: "fr").data else { return nil }
    return Described(locality: found.locality?.name, address: found.humanAddress)
  }
}
