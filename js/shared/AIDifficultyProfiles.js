// Generated from the design spec: difficulty_tiers
export const DIFFICULTIES = ["Easy","Normal","Hard","Brutal","Nightmare"];
export const AI_PROFILES = {
  Easy: {
    decision_tick_interval_sec: 4.5,
    max_actions_per_minute: 18,
    economy_income_multiplier: 0.75,
    fog_of_war_cheat: false,
    build_speed_multiplier: 0.85,
    max_active_military_ratio_of_cap: 0.55,
    expands_to_gold_oil: false,
    builds_oil_pumps: "delayed_after_6_minutes",
    builds_helipad: false,
    builds_missile_trucks: false,
    builds_missile_or_air_defense: false,
    uses_barge_amphibious: false,
    uses_mines: false,
    micro_behaviors: {
      focus_fire: false,
      kite_or_retreat_low_hp: false,
      helicopter_aa_dodge: false,
      medic_hospital_pullback: false,
      counter_composition_switching: false
    },
    attack_wave_interval_sec: 120,
    attack_wave_style: "small_uncoordinated_infantry_trickle_nearest_lane",
    team_coordination: "independent_no_joint_pushes"
  },
  Normal: {
    decision_tick_interval_sec: 2.8,
    max_actions_per_minute: 38,
    economy_income_multiplier: 1,
    fog_of_war_cheat: false,
    build_speed_multiplier: 1,
    max_active_military_ratio_of_cap: 0.75,
    expands_to_gold_oil: "safe_nearby_tiles_only",
    builds_oil_pumps: "after_3_farms",
    builds_helipad: "rare_late_game_after_12_minutes",
    builds_missile_trucks: true,
    builds_missile_or_air_defense: "reactive_after_first_hit",
    uses_barge_amphibious: false,
    uses_mines: "sparse_core_entrances",
    micro_behaviors: {
      focus_fire: "targets_closest_threat",
      kite_or_retreat_low_hp: "retreats_only_below_20pct_hp",
      helicopter_aa_dodge: false,
      medic_hospital_pullback: true,
      counter_composition_switching: "basic_anti_tank_rocketeers"
    },
    attack_wave_interval_sec: 85,
    attack_wave_style: "balanced_infantry_plus_light_tank_single_axis",
    team_coordination: "responds_to_allied_core_under_attack_within_45s"
  },
  Hard: {
    decision_tick_interval_sec: 1.5,
    max_actions_per_minute: 72,
    economy_income_multiplier: 1,
    fog_of_war_cheat: false,
    build_speed_multiplier: 1,
    max_active_military_ratio_of_cap: 0.92,
    expands_to_gold_oil: "actively_contests_mid_map_gold_and_oil_rigs",
    builds_oil_pumps: "optimal_timing_immediately_after_3_farms",
    builds_helipad: "after_7_minutes_if_economy_positive",
    builds_missile_trucks: true,
    builds_missile_or_air_defense: "proactive_at_core_and_main_oil",
    uses_barge_amphibious: true,
    uses_mines: "choke_points_and_oil_rig_approaches",
    micro_behaviors: {
      focus_fire: "targets_low_hp_high_value_units_first",
      kite_or_retreat_low_hp: "retreats_vehicles_below_35pct_to_hospital_or_harbor",
      helicopter_aa_dodge: "50pct_chance_pull_back_on_lock_warning",
      medic_hospital_pullback: true,
      counter_composition_switching: "full_rock_paper_scissors_counter_matrix"
    },
    attack_wave_interval_sec: 55,
    attack_wave_style: "combined_arms_heavy_tank_front_missile_truck_back_harass_humvees",
    team_coordination: "synchronized_two_bot_pincer_attacks_plus_defensive_peel"
  },
  Brutal: {
    decision_tick_interval_sec: 0.85,
    max_actions_per_minute: 115,
    economy_income_multiplier: 1.2,
    fog_of_war_cheat: "remembers_enemy_economy_positions_longer_no_stealth_bush_cheat",
    build_speed_multiplier: 1.15,
    max_active_military_ratio_of_cap: 1,
    expands_to_gold_oil: "aggressive_multi_builder_expansion_plus_denies_enemy_farms",
    builds_oil_pumps: "frame_tight_upgrade_chain_zero_idle_coins",
    builds_helipad: "fast_tech_rush_by_minute_5_to_6",
    builds_missile_trucks: "screened_by_heavy_tanks_and_rocketeers",
    builds_missile_or_air_defense: "layered_overlapping_rings_protecting_core_and_helipads",
    uses_barge_amphibious: "flank_drops_while_main_army_distracts",
    uses_mines: "clustered_chain_detonation_traps_in_bushes_and_bridges",
    micro_behaviors: {
      focus_fire: "optimal_dps_overkill_prevention",
      kite_or_retreat_low_hp: "stutter_step_kiting_plus_immediate_30pct_burn_avoidance_retreat",
      helicopter_aa_dodge: "85pct_lock_on_evasion_and_re_angle_flank",
      medic_hospital_pullback: "auto_rotation_healthy_in_front_injured_in_back",
      counter_composition_switching: "instant_queue_pivot_on_scout_intel"
    },
    attack_wave_interval_sec: 35,
    attack_wave_style: "multi_prong_economy_raid_plus_timed_core_siege",
    team_coordination: "3_bot_triangulated_flanks_shared_defense_and_economy_funnel_targeting"
  },
  Nightmare: {
    decision_tick_interval_sec: 0.45,
    max_actions_per_minute: 190,
    economy_income_multiplier: 1.45,
    fog_of_war_cheat: "partial_strategic_awareness_enemy_core_and_income_tier_only_respects_bush_stealth_toggle",
    build_speed_multiplier: 1.25,
    max_active_military_ratio_of_cap: 1,
    expands_to_gold_oil: "frame_optimal_map_control_with_forward_radar_and_harassment",
    builds_oil_pumps: "continuous_zero_float_macro_spending",
    builds_helipad: "multi_pad_production_synchronized_snipe_squads",
    builds_missile_trucks: "max_range_6_hex_artillery_leapfrog_with_wall_breach_focus",
    builds_missile_or_air_defense: "redundancy_coverage_against_simultaneous_air_and_siege",
    uses_barge_amphibious: "simultaneous_naval_destroyer_bombardment_plus_barge_backdoor",
    uses_mines: "predictive_choke_mining_and_bait_pulling_into_chain_blasts",
    micro_behaviors: {
      focus_fire: "exact_armor_class_optimal_target_assignment_per_unit",
      kite_or_retreat_low_hp: "frame_accurate_pullback_before_lethal_volley_and_helipad_juggling",
      helicopter_aa_dodge: "98pct_lock_on_evasion_max_range_poking",
      medic_hospital_pullback: "humvee_evac_shuttle_of_wounded_elites_to_rear_hospital",
      counter_composition_switching: "predictive_pre_counter_before_player_tech_finishes"
    },
    attack_wave_interval_sec: 22,
    attack_wave_style: "relentless_multi_domain_pressure_sniper_income_kills_air_flanks_heavy_siege",
    team_coordination: "perfect_3_bot_hive_synergy_weakest_player_isolation_and_instant_ally_core_peel"
  }
};
