-- OpenAfricaMaps BICYCLE profile (OSRM v4)
api_version = 4

Set = require('lib/set')
Sequence = require('lib/sequence')
Handlers = require("lib/way_handlers")
find_access_tag = require("lib/access").find_access_tag

function setup()
  local default_speed = 15
  return {
    properties = {
      weight_name                     = 'duration',
      max_speed_for_map_matching      = 60 / 3.6,
      call_tagless_node_function      = false,
      traffic_light_penalty           = 2,
      u_turn_penalty                  = 15,
      continue_straight_at_waypoint  = false,
      use_turn_restrictions          = true,
    },

    default_mode              = mode.cycling,
    default_speed             = default_speed,
    oneway_handling           = true,
    turn_penalty              = 5,
    turn_bias                 = 1.2,

    barrier_whitelist = Set {
      'cattle_grid', 'cycle_barrier', 'bollard', 'entrance', 'no'
    },

    access_tag_whitelist = Set {
      'yes', 'bicycle', 'permissive', 'designated'
    },

    access_tag_blacklist = Set {
      'no', 'agricultural', 'forestry', 'private', 'delivery'
    },

    restricted_access_tag_list = Set {},
    restricted_highway_whitelist = Set {},
    construction_whitelist = Set {},

    access_tags_hierarchy = Sequence {
      'bicycle', 'vehicle', 'access'
    },

    restrictions = Sequence {
      'bicycle'
    },

    classes = Sequence { 'ferry', 'unpaved' },

    excludable = Sequence {
      Set {'ferry'},
      Set {'unpaved'},
      Set {'ferry', 'unpaved'}
    },

    avoid = Set {
      'motorway', 'motorway_link', 'trunk', 'trunk_link',
      'impassable', 'construction', 'proposed', 'steps'
    },

    speeds = Sequence {
      highway = {
        cycleway        = 18,
        primary         = 16,
        primary_link    = 14,
        secondary       = 16,
        secondary_link  = 14,
        tertiary        = 15,
        tertiary_link   = 13,
        unclassified    = 14,
        residential     = 14,
        living_street   = 10,
        service         = 12,
        track           = 12,
        path            = 10,
        footway         = 8,
        pedestrian      = 8,
      }
    },

    route_speeds = {
      ferry = 5
    },

    bridge_speeds = {},

    surface_speeds = {
      asphalt       = 18,
      paved         = 18,
      compacted     = 15,
      fine_gravel   = 14,
      gravel        = 11,
      unpaved       = 12,
      dirt          = 10,
      laterite      = 11,
      sand          = 7,
      mud           = 5,
    },

    tracktype_speeds = {
      grade1 = 15,
      grade2 = 12,
      grade3 = 10,
      grade4 = 8,
      grade5 = 6
    },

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
    if barrier and not profile.barrier_whitelist[barrier] then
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
    WayHandlers.oneway,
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
  if turn.has_traffic_light then
    turn.duration = profile.properties.traffic_light_penalty
  else
    turn.duration = 0
  end
  if turn.angle and math.abs(turn.angle) > 25 then
    turn.duration = turn.duration + profile.turn_penalty
  end
end

return {
  setup = setup,
  process_way = process_way,
  process_node = process_node,
  process_turn = process_turn
}
