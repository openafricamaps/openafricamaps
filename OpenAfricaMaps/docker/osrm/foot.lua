-- OpenAfricaMaps FOOT profile (OSRM v4)
api_version = 4

Set = require('lib/set')
Sequence = require('lib/sequence')
Handlers = require("lib/way_handlers")
Relations = require("lib/relations")
find_access_tag = require("lib/access").find_access_tag

function setup()
  local walking_speed = 5
  return {
    properties = {
      weight_name                     = 'duration',
      max_speed_for_map_matching      = 40 / 3.6,
      call_tagless_node_function      = false,
      traffic_light_penalty           = 2,
      u_turn_penalty                  = 2,
      continue_straight_at_waypoint  = false,
      use_turn_restrictions          = false,
    },

    default_mode              = mode.walking,
    default_speed             = walking_speed,
    oneway_handling           = 'specific',

    barrier_blacklist = Set {
      'yes', 'wall', 'fence'
    },

    access_tag_whitelist = Set {
      'yes', 'foot', 'permissive', 'designated'
    },

    access_tag_blacklist = Set {
      'no', 'agricultural', 'forestry', 'private', 'delivery'
    },

    restricted_access_tag_list = Set {},

    restricted_highway_whitelist = Set {},

    construction_whitelist = Set {},

    access_tags_hierarchy = Sequence {
      'foot', 'access'
    },

    restrictions = Sequence {
      'foot'
    },

    classes = Sequence { 'ferry', 'unpaved' },

    excludable = Sequence {
      Set {'ferry'},
      Set {'unpaved'},
      Set {'ferry', 'unpaved'}
    },

    avoid = Set {
      'trunk', 'trunk_link', 'motorway', 'motorway_link',
      'impassable', 'construction', 'proposed'
    },

    speeds = Sequence {
      highway = {
        primary         = walking_speed,
        primary_link    = walking_speed,
        secondary       = walking_speed,
        secondary_link  = walking_speed,
        tertiary        = walking_speed,
        tertiary_link   = walking_speed,
        unclassified    = walking_speed,
        residential     = walking_speed,
        road            = walking_speed,
        living_street   = walking_speed,
        service         = walking_speed,
        track           = walking_speed,
        path            = walking_speed,
        steps           = walking_speed * 0.7,
        pedestrian      = walking_speed,
        footway         = walking_speed,
        pier            = walking_speed,
      }
    },

    route_speeds = {
      ferry = 5
    },

    bridge_speeds = {},

    surface_speeds = {
      fine_gravel = walking_speed * 0.9,
      gravel      = walking_speed * 0.85,
      unpaved     = walking_speed * 0.9,
      dirt        = walking_speed * 0.85,
      sand        = walking_speed * 0.7,
      mud         = walking_speed * 0.5,
    },

    tracktype_speeds = {},
    smoothness_speeds = {}
  }
end

function process_node(profile, node, result)
  local access = find_access_tag(node, profile.access_tags_hierarchy)
  if access then
    if profile.access_tag_blacklist[access] then
      result.barrier = true
    end
  else
    local barrier = node:get_value_by_key("barrier")
    if barrier and profile.barrier_blacklist[barrier] then
      result.barrier = true
    end
  end
  local hw = node:get_value_by_key("highway")
  if hw == "traffic_signals" then
    result.traffic_lights = true
  end
end

function process_way(profile, way, result)
  local data = {
    highway = way:get_value_by_key('highway'),
    bridge = way:get_value_by_key('bridge'),
    route = way:get_value_by_key('route')
  }
  if not data.highway and not data.route then return end

  local handlers = Sequence {
    WayHandlers.default_mode,
    WayHandlers.blocked_ways,
    WayHandlers.avoid_ways,
    WayHandlers.access,
    WayHandlers.ferries,
    WayHandlers.speed,
    WayHandlers.surface,
    WayHandlers.classes,
    WayHandlers.names,
    WayHandlers.weights
  }
  WayHandlers.run(profile, way, result, data, handlers)

  local surface = way:get_value_by_key('surface')
  if data.highway == 'track'
     or surface == 'unpaved' or surface == 'dirt' or surface == 'earth'
     or surface == 'sand' or surface == 'gravel' or surface == 'laterite'
     or surface == 'mud' or surface == 'ground' or surface == 'clay' then
    result.forward_classes["unpaved"] = true
    result.backward_classes["unpaved"] = true
  end
end

function process_turn(profile, turn)
  turn.duration = 0
  if turn.has_traffic_light then
    turn.duration = profile.properties.traffic_light_penalty
  end
end

return {
  setup = setup,
  process_way = process_way,
  process_node = process_node,
  process_turn = process_turn
}
