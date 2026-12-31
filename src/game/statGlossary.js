// Comprehensive Glossary of all Stats, Advanced Metrics, Tracking Stats,
// Team/Standings Columns, Player Attributes, Tendencies, Personality Traits, and Referee Ratings.
// Used by StatGlossaryOverlay when holding down on any stat or attribute across the app.

import { PERSONALITY_TRAITS } from './personalityEngine.js';
import { REF_TRAIT_DEFS } from './refereeEngine.js';

// Exact-case overrides (for acronyms whose meaning depends on capitalization, e.g., Grd vs GRD)
const EXACT_CASE_ENTRIES = {
  Grd: {
    term: 'Grd',
    name: 'Referee Performance Grade',
    cat: 'Officials',
    desc: 'Live officiating letter grade from A+ to F based on call accuracy, clutch composure, game control, overturned challenges, and controversies.',
  },
  GRD: {
    term: 'GRD',
    name: 'Grudge Memory',
    cat: 'Officials',
    desc: 'How strongly an official remembers past run-ins, techs, or arguments with a player or coach and carries slight tension into future meetings.',
  },
};

const BASE_ENTRIES = [
  // ===== TRADITIONAL & BOX SCORE STATS =====
  ['GP', 'Games Played', 'Traditional', 'Total number of games the player or official has appeared in.'],
  ['GS', 'Games Started', 'Traditional', 'Number of games in which the player was in the starting five.'],
  ['MP', 'Minutes Played', 'Traditional', 'Total minutes played on the court.'],
  ['MIN', 'Minutes', 'Traditional', 'Minutes played on the court or target rotation minutes per game.'],
  ['MPG', 'Minutes Per Game', 'Traditional', 'Average minutes played per game.'],
  ['PTS', 'Points', 'Traditional', 'Total points scored from 2-pointers, 3-pointers, and free throws.'],
  ['PPG', 'Points Per Game', 'Traditional', 'Average points scored per game.'],
  ['FG', 'Field Goals Made', 'Traditional', 'Total made 2-point and 3-point shots (excludes free throws).'],
  ['FGM', 'Field Goals Made', 'Traditional', 'Total field goals made from the floor.'],
  ['FGA', 'Field Goals Attempted', 'Traditional', 'Total field goal shots attempted from the floor.'],
  ['FG%', 'Field Goal Percentage', 'Traditional', 'Percentage of field goal attempts made (FGM ÷ FGA).'],
  ['3P', '3-Pointers Made', 'Traditional', 'Made shots from beyond the 3-point arc.'],
  ['3PT', '3-Point Shots', 'Traditional', '3-point field goals made and attempted from behind the arc.'],
  ['3PM', '3-Pointers Made', 'Traditional', 'Total 3-point shots made.'],
  ['3PA', '3-Pointers Attempted', 'Traditional', 'Total 3-point shots attempted.'],
  ['3P%', '3-Point Percentage', 'Traditional', 'Percentage of 3-point attempts made (3PM ÷ 3PA).'],
  ['2P', '2-Pointers Made', 'Traditional', 'Made field goals from inside the 3-point arc.'],
  ['2PA', '2-Pointers Attempted', 'Traditional', 'Attempted field goals from inside the 3-point arc.'],
  ['2P%', '2-Point Percentage', 'Traditional', 'Percentage of 2-point field goal attempts made.'],
  ['FT', 'Free Throws Made', 'Traditional', 'Made free throws from the charity stripe.'],
  ['FTM', 'Free Throws Made', 'Traditional', 'Total free throws made.'],
  ['FTA', 'Free Throws Attempted', 'Traditional', 'Total free throws attempted.'],
  ['FT%', 'Free Throw Percentage', 'Traditional', 'Percentage of free throws made (FTM ÷ FTA).'],
  ['ORB', 'Offensive Rebounds', 'Traditional', 'Rebounds grabbed off your own team’s missed shots for second-chance possessions.'],
  ['OREB', 'Offensive Rebounds', 'Traditional', 'Rebounds grabbed off your own team’s missed shots.'],
  ['DRB', 'Defensive Rebounds', 'Traditional', 'Rebounds secured off the opponent’s missed shots to end their possession.'],
  ['DREB', 'Defensive Rebounds', 'Traditional', 'Rebounds secured off the opponent’s missed shots.'],
  ['TRB', 'Total Rebounds', 'Traditional', 'Combined offensive and defensive rebounds (ORB + DRB).'],
  ['REB', 'Rebounds', 'Traditional', 'Total offensive and defensive rebounds grabbed.'],
  ['RPG', 'Rebounds Per Game', 'Traditional', 'Average total rebounds per game.'],
  ['AST', 'Assists', 'Traditional', 'Passes that directly lead to a teammate’s made basket.'],
  ['APG', 'Assists Per Game', 'Traditional', 'Average assists per game.'],
  ['STL', 'Steals', 'Traditional', 'Times a defender legally takes the ball away or deflects a pass for a turnover.'],
  ['SPG', 'Steals Per Game', 'Traditional', 'Average steals per game.'],
  ['BLK', 'Blocks', 'Traditional', 'Opponent shot attempts legally deflected or rejected on the way up.'],
  ['BPG', 'Blocks Per Game', 'Traditional', 'Average blocked shots per game.'],
  ['STL / BLK', 'Steals & Blocks Per Game', 'Traditional', 'Combined defensive playmaking — average steals and blocks per game.'],
  ['TOV', 'Turnovers', 'Traditional', 'Possessions lost to the opponent via steals, bad passes, charges, or violations.'],
  ['TPG', 'Turnovers Per Game', 'Traditional', 'Average turnovers committed per game.'],
  ['PF', 'Personal Fouls', 'Traditional', 'Total personal fouls committed (6 fouls = foul out). In position columns, stands for Power Forward.'],
  ['+/-', 'Plus / Minus', 'Traditional', 'Team point differential while the player was on the court.'],
  ['AND1', 'And-Ones', 'Traditional', 'Made baskets while fouled that earned a bonus free throw.'],
  ['DNK', 'Dunks', 'Traditional', 'Total dunks finished at the rim.'],
  ['TOT', 'Total Score', 'Traditional', 'Total points scored across all quarters and overtimes.'],
  ['OPP', 'Opponent Points Per Game', 'Team Stat', 'Average points allowed to opponents per game.'],
  ['OPPG', 'Opponent Points Per Game', 'Team Stat', 'Average points allowed to opponents per game.'],

  // ===== ADVANCED STATS =====
  ['PER', 'Player Efficiency Rating', 'Advanced', 'Per-minute all-in-one production metric where 15.0 is league average and 25+ is MVP-caliber.'],
  ['TS%', 'True Shooting Percentage', 'Advanced', 'Overall scoring efficiency accounting for 2-pointers, 3-pointers, and free throws together.'],
  ['eFG%', 'Effective Field Goal %', 'Advanced', 'Field goal percentage adjusted to reflect that 3-pointers are worth 50% more than 2-pointers.'],
  ['eFG', 'Effective Field Goal %', 'Advanced', 'Field goal percentage adjusted for the extra value of 3-point shots.'],
  ['3PAr', '3-Point Attempt Rate', 'Advanced', 'Share of total field goal attempts taken from 3-point range (3PA ÷ FGA).'],
  ['3PAR', '3-Point Attempt Rate', 'Advanced', 'Share of total field goal attempts taken from behind the 3-point arc.'],
  ['FTr', 'Free Throw Attempt Rate', 'Advanced', 'Ratio of free throw attempts to field goal attempts (FTA ÷ FGA) — measures foul-drawing rate.'],
  ['FTR', 'Free Throw Attempt Rate', 'Advanced', 'Ratio of free throw attempts to field goal attempts (FTA ÷ FGA).'],
  ['ORB%', 'Offensive Rebound %', 'Advanced', 'Estimated percentage of available offensive rebounds grabbed while on the floor.'],
  ['DRB%', 'Defensive Rebound %', 'Advanced', 'Estimated percentage of available defensive rebounds grabbed while on the floor.'],
  ['TRB%', 'Total Rebound %', 'Advanced', 'Estimated percentage of all available rebounds grabbed while on the floor.'],
  ['AST%', 'Assist Percentage', 'Advanced', 'Estimated percentage of teammate field goals assisted by this player while on the floor.'],
  ['STL%', 'Steal Percentage', 'Advanced', 'Estimated percentage of opponent possessions that end in a steal by this player.'],
  ['BLK%', 'Block Percentage', 'Advanced', 'Estimated percentage of opponent 2-point shots blocked by this player while on the floor.'],
  ['TOV%', 'Turnover Percentage', 'Advanced', 'Estimated turnovers committed per 100 plays used by the player or team.'],
  ['USG%', 'Usage Percentage', 'Advanced', 'Percentage of team possessions finished by this player via a shot, free throws, or turnover while on the floor.'],
  ['USG', 'Usage Percentage', 'Advanced', 'Percentage of team possessions used by this player while on the floor.'],
  ['AST/TO', 'Assist-to-Turnover Ratio', 'Advanced', 'Assists divided by turnovers — measures playmaking security and decision-making.'],
  ['ORtg', 'Offensive Rating', 'Advanced', 'Points produced per 100 possessions (higher is better; ~114 is league average).'],
  ['DRtg', 'Defensive Rating', 'Advanced', 'Points allowed per 100 possessions (lower is better; ~114 is league average).'],
  ['NetRtg', 'Net Rating', 'Advanced', 'Point differential per 100 possessions (ORtg minus DRtg). Positive means outscoring opponents.'],
  ['Net Rating', 'Net Rating', 'Advanced', 'Point differential per 100 possessions (Offensive Rating minus Defensive Rating).'],
  ['Pace', 'Pace Factor', 'Advanced', 'Estimated number of possessions a team plays per 48 minutes (higher = faster tempo).'],
  ['GmSc', 'Game Score', 'Advanced', 'Single-game all-around box score metric (10 is average; 25+ is a dominant performance).'],
  ['OBPM', 'Offensive Box Plus/Minus', 'Advanced', 'Estimated offensive points per 100 possessions contributed above a league-average player (0.0).'],
  ['DBPM', 'Defensive Box Plus/Minus', 'Advanced', 'Estimated defensive points per 100 possessions saved above a league-average player (0.0).'],
  ['BPM', 'Box Plus/Minus', 'Advanced', 'Total impact per 100 possessions above league average (OBPM + DBPM). +5 or higher is All-NBA level.'],
  ['VORP', 'Value Over Replacement Player', 'Advanced', 'Cumulative value produced above a replacement-level player (-2.0 BPM), scaled by playing time.'],
  ['WS', 'Win Shares', 'Advanced', 'Estimated number of team wins credited to a player based on offensive and defensive contributions.'],
  ['WS/48', 'Win Shares Per 48 Minutes', 'Advanced', 'Win Shares normalized per 48 minutes played (~0.100 is league average; 0.200+ is superstar).'],

  // ===== DEFENSE & TRACKING STATS =====
  ['DFG%', 'Defended Field Goal %', 'Defense & Tracking', 'Opponent shooting percentage on shots contested by this defender (lower is better).'],
  ['Def FG%', 'Defended Field Goal %', 'Defense & Tracking', 'Opponent FG% on shots directly contested by this defender (lower is better).'],
  ['RimDFG%', 'Rim Defended FG%', 'Defense & Tracking', 'Opponent shooting percentage at the rim when contested by this defender (lower is better).'],
  ['Rim Def FG%', 'Rim Defended FG%', 'Defense & Tracking', 'Opponent FG% on rim attempts contested by this defender (lower is better).'],
  ['RimDef/G', 'Rim Contests Per Game', 'Defense & Tracking', 'Average shots defended at the rim per game — measures rim protection volume.'],
  ['Rim Def/G', 'Rim Contests Per Game', 'Defense & Tracking', 'Average rim shot attempts contested per game.'],
  ['D3P%', 'Defended 3-Point %', 'Defense & Tracking', 'Opponent 3-point percentage when guarded by this defender (lower is better).'],
  ['Def 3P%', 'Defended 3-Point %', 'Defense & Tracking', 'Opponent 3PT% on shots contested by this defender (lower is better).'],
  ['BlowBy%', 'Blow-By Rate Allowed', 'Defense & Tracking', 'Percentage of point-of-attack drives where the ball-handler got past this defender (lower is better).'],
  ['Blow-By%', 'Blow-By Rate Allowed', 'Defense & Tracking', 'Percentage of on-ball drives where the offensive player blew past this defender (lower is better).'],
  ['OffBB%', 'Offensive Blow-By Rate', 'Defense & Tracking', 'Percentage of drives where this ball-handler beat their primary defender off the dribble.'],
  ['Off Blow-By%', 'Offensive Blow-By Rate', 'Defense & Tracking', 'Percentage of drives where this player beat their defender off the bounce.'],
  ['Defl/G', 'Deflections Per Game', 'Defense & Tracking', 'Average passes or dribbles tipped/deflected per game by active hands on defense.'],
  ['Cont/G', 'Contested Shots Per Game', 'Defense & Tracking', 'Average opponent shot attempts closely contested per game.'],
  ['Contest/G', 'Contested Shots Per Game', 'Defense & Tracking', 'Average opponent shots contested per game.'],
  ['Drv/G', 'Drives Per Game', 'Defense & Tracking', 'Average penetrating drives toward the paint per game.'],
  ['Drives/G', 'Drives Per Game', 'Defense & Tracking', 'Average penetrating drives toward the basket per game.'],
  ['PotAst/G', 'Potential Assists Per Game', 'Defense & Tracking', 'Average passes per game leading to an immediate shot attempt (whether made or missed).'],
  ['Pot AST/G', 'Potential Assists Per Game', 'Defense & Tracking', 'Average passes per game that set up a teammate’s shot attempt (made or missed).'],
  ['Loose/G', 'Loose Balls Recovered / G', 'Defense & Tracking', 'Average hustle loose-ball recoveries won per game.'],

  // ===== STANDINGS, ROSTER & TEAM ACRONYMS =====
  ['OVR', 'Overall Rating', 'Rating', 'Composite 1–99 overall player or referee skill rating weighted by position or role.'],
  ['POT', 'Potential Rating', 'Rating', 'Projected peak Overall rating (1–99) a young player can develop into over their career.'],
  ['Pos', 'Position', 'Roster', 'Primary basketball position (PG, SG, SF, PF, or C).'],
  ['PG', 'Point Guard', 'Position', 'Primary ball-handler and floor general who initiates the offense.'],
  ['SG', 'Shooting Guard', 'Position', 'Perimeter scorer and secondary creator who stretches the floor and defends wings.'],
  ['SF', 'Small Forward', 'Position', 'Versatile wing who scores inside and out and guards multiple positions.'],
  ['C', 'Center', 'Position', 'Interior anchor responsible for rim protection, rebounding, screens, and paint finishing.'],
  ['TM', 'Team', 'Roster', 'Three-letter team abbreviation.'],
  ['W', 'Wins', 'Standings', 'Regular-season wins.'],
  ['L', 'Losses', 'Standings', 'Regular-season losses.'],
  ['W-L', 'Win-Loss Record', 'Standings', 'Team regular-season wins and losses.'],
  ['PCT', 'Winning Percentage', 'Standings', 'Share of games won (Wins ÷ Total Games).'],
  ['GB', 'Games Behind', 'Standings', 'Number of games behind the conference or division leader.'],
  ['DIV', 'Division Record', 'Standings', 'Win-loss record against teams in the same division (key tiebreaker for division titles).'],
  ['Div', 'Division', 'Standings', 'Team’s NBA division (3 divisions per conference).'],
  ['CONF', 'Conference Record', 'Standings', 'Win-loss record against teams in the same conference.'],
  ['HOME', 'Home Record', 'Standings', 'Win-loss record in home arena games.'],
  ['AWAY', 'Road Record', 'Standings', 'Win-loss record in away games.'],
  ['L10', 'Last 10 Games', 'Standings', 'Win-loss record over the team’s most recent 10 games.'],
  ['STRK', 'Current Streak', 'Standings', 'Consecutive wins (W) or losses (L).'],
  ['Exp W', 'Expected Wins', 'Standings', 'Pythagorean projected win total based on points scored vs. points allowed.'],
  ['Seed', 'Playoff Seed', 'Standings', 'Current conference playoff seeding (1–6 automatic, 7–10 Play-In Tournament).'],
  ['Yrs', 'Contract Years Left', 'Roster', 'Number of seasons remaining on the player’s current contract.'],
  ['Role', 'Rotation Role', 'Roster', 'Starter (STR) or Bench (BN) rotation assignment.'],
  ['Focus', 'Training Focus', 'Roster', 'Skill area this player prioritizes during in-season and offseason development.'],
  ['OFF', 'Coach Offense Rating', 'Coaching', 'Head coach’s offensive scheme execution and play-calling rating (1–99).'],
  ['DEF', 'Coach Defense Rating', 'Coaching', 'Head coach’s defensive gameplanning and adjustment rating (1–99).'],
  ['DEV', 'Coach Development Rating', 'Coaching', 'Head coach’s ability to accelerate young player skill growth (1–99).'],
  ['SCHEME FIT', 'Scheme Familiarity', 'Coaching', 'How well the roster knows and executes the current offensive and defensive schemes (0–100%).'],
  ['BUY-IN', 'Coaching Buy-In', 'Coaching', 'How effectively coaching sticks with the roster, driven by players’ Coachability and Leadership.'],
  ['CHAL', "Coach's Challenges Left", 'In-Game', 'Remaining NBA Coach’s Challenges. Win your 1st challenge to keep your timeout and earn a 2nd challenge.'],
  ['FA', 'Free Agent', 'Roster', 'Unsigned player available on the free-agency market.'],
  ['SUSP', 'Suspended', 'Status', 'Games remaining on a league suspension (fights, leaving the bench, or accumulated techs/flagrants).'],
  ['TRADE REQ', 'Trade Demand', 'Status', 'Player is unhappy with role or losing and has requested a trade.'],
  ['DUR', 'Durability', 'Rating', '25–99 resistance to injuries during physical contact, hard cuts, landings, and heavy minutes.'],
  ['Durability', 'Durability', 'Rating', '25–99 resistance to injuries during physical contact, hard cuts, landings, and heavy minutes.'],
  ['Fatigue', 'Cumulative Fatigue', 'Status', '0–100 physical wear from minutes played and back-to-backs. Higher fatigue increases injury risk; rest days recover it.'],
  ['KNOCK', 'Active Knock', 'Status', 'Minor bump or soreness the player plays through with a small temporary rating penalty.'],
  ['RTN', 'Gradual Return Ramp', 'Status', 'Games remaining until ratings fully return to 100% after coming back from injury.'],
  ['Short-Term Wear', 'Short-Term Acute Wear & Tear', 'Medical', '0–100 in-season strain from minutes, back-to-backs, knocks, and recent injuries. Recovers with rest days; crossing 65 bleeds permanent wear into Long-Term.'],
  ['Long-Term Wear', 'Long-Term Career Wear & Tear', 'Medical', '0–100 career structural mileage and scar tissue from prior surgeries, chronic injuries, and age. Amplifies Short-Term strain buildup and slows rest-day recovery.'],
  ['Combined Risk', 'Combined Injury & Re-Injury Risk', 'Medical', '0–100 blended risk score combining Short-Term acute strain, Long-Term structural wear, and their compounding synergy on each body zone.'],
  ['Wear & Tear', 'Dual Wear & Tear System', 'Medical', 'Tracks Short-Term acute fatigue and Long-Term career structural mileage separately on every body part, then links them into overall injury & re-injury risk.'],

  // ===== OFFICIALS / REFEREE TABLE & PROFILE STATS =====
  ['Exp', 'Experience (Years)', 'Officials', 'Seasons of NBA officiating experience (R = Rookie official).'],
  ['ACC', 'Call Accuracy', 'Officials', 'Base accuracy rate (1–99) on judging whether contact was truly a foul.'],
  ['TGH', 'Whistle Tightness', 'Officials', 'How quickly contact draws a foul whistle (higher = tighter whistle, more free throws).'],
  ['CON', 'Consistency', 'Officials', 'How steady the official’s strike zone stays from tip-off to the final buzzer.'],
  ['TCH', 'Tech Threshold', 'Officials', 'Tolerance for complaining and jawing (lower = quicker trigger on technical fouls).'],
  ['CTL', 'Game Control', 'Officials', 'Ability to calm chippiness and stop game Heat from boiling over (Crew Chief counts most).'],
  ['STR', 'Star Deference', 'Officials', 'How much benefit of the doubt star players receive on close 50/50 calls.'],
  ['HME', 'Home Crowd Susceptibility', 'Officials', 'Small tilt toward the home team on 50/50 whistles when the arena gets loud.'],
  ['CMP', 'Composure', 'Officials', 'Ability to stay accurate late in close crunch-time or hostile playoff atmospheres.'],
  ['STM', 'Stamina', 'Officials', 'Late-game positioning and focus; low stamina causes more missed calls in Q4/OT.'],
  ['Call%', 'Call Accuracy %', 'Officials', 'Percentage of evaluated contact plays called correctly by this official or crew.'],
  ['Call Accuracy', 'Call Accuracy %', 'Officials', 'Percentage of contact plays ruled correctly (excluding missed and phantom calls).'],
  ['Close-Game Acc', 'Clutch Call Accuracy', 'Officials', 'Call accuracy specifically during close late-game crunch-time possessions.'],
  ['T', 'Technical Fouls', 'Officials', 'Technical fouls called (2 techs in a game = automatic ejection; 16 in a season = suspension).'],
  ['EJ', 'Ejections', 'Officials', 'Players tossed from games via 2 technical fouls, Flagrant 2, or fighting.'],
  ['Heat', 'Game Heat Meter', 'Officials', '0–100 chippiness & intensity meter. 40+ triggers jawing, 60+ techs/Flagrant 1s, 80+ scuffles/Flagrant 2s.'],
  ['Peak Heat', 'Peak Game Heat', 'Officials', 'Highest intensity level (0–100) reached during the matchup.'],
  ['Avg Heat', 'Average Game Heat', 'Officials', 'Average chippiness level across games officiated.'],
  ['Avg / Peak Heat', 'Average & Peak Heat', 'Officials', 'Average game Heat and highest single-game Heat experienced by this official.'],
  ['Missed', 'Missed Calls', 'Officials', 'True fouls that went uncalled (no-calls).'],
  ['Phantom', 'Soft / Phantom Calls', 'Officials', 'Clean plays mistakenly whistled as fouls (prime Coach’s Challenge targets).'],
  ['Soft', 'Soft / Phantom Calls', 'Officials', 'Clean plays mistakenly whistled as fouls.'],
  ['Challenges (OVT)', 'Challenges & Overturned Calls', 'Officials', 'Total Coach’s Challenges lodged against this official and how many Replay Center overturned.'],
  ['Games (Chief)', 'Games & Crew Chief Games', 'Officials', 'Total games officiated and how many times assigned as lead Crew Chief.'],
  ['Techs / Ejections', 'Technicals & Ejections', 'Officials', 'Total technical fouls issued and player ejections called.'],
  ['Home / Away Fouls', 'Home vs. Away Fouls', 'Officials', 'Split of personal fouls called against home teams versus road teams.'],
  ['Acc', 'Crew Call Accuracy', 'Officials', 'Percentage of contact plays ruled accurately by the three-person officiating crew.'],
  ['Chal', 'Challenges Overturned / Total', 'Officials', 'Coach’s Challenges overturned out of total challenges used in this game.'],

  // ===== PLAYER ATTRIBUTES (ALL 33) =====
  ['3PT Shot', '3-Point Shooting', 'Attribute', 'Accuracy and range on catch-and-shoot and off-the-dribble 3-pointers.'],
  ['Mid-Range', 'Mid-Range Shooting', 'Attribute', 'Accuracy on pull-ups, fadeaways, and elbow jumpers inside the 3-point arc.'],
  ['Layup / Drive', 'Layup & Rim Finishing', 'Attribute', 'Touch, body control, and finishing efficiency when attacking the basket through traffic.'],
  ['Close Shot', 'Close Shot Touch', 'Attribute', 'Efficiency on floaters, runners, hook shots, and short paint finishes near the rim.'],
  ['Shot Creation', 'Self-Created Shooting', 'Attribute', 'Ability to create separation and hit tough unassisted off-the-dribble jumpers.'],
  ['Draw Foul', 'Foul-Drawing Craft', 'Attribute', 'Skill at initiating contact on drives and pump fakes to earn trips to the free-throw line.'],
  ['Free Throw', 'Free Throw Shooting', 'Attribute', 'Accuracy at the free-throw line, especially under fatigue and late-game pressure.'],
  ['Post Control', 'Post-Up Skill', 'Attribute', 'Footwork, drop-steps, back-downs, and scoring efficiency operating with back to the basket.'],
  ['Passing', 'Passing & Vision', 'Attribute', 'Accuracy on skip passes, pocket passes, and drive-and-kicks while limiting turnovers.'],
  ['Ball Handle', 'Ball Handling', 'Attribute', 'Dribble security against steals plus crossover/hesitation effectiveness to break down defenders.'],
  ['First Step', 'Explosive First Step', 'Attribute', 'Initial burst off the catch or dribble that drives blow-by rate past on-ball defenders.'],
  ['Screen Setting', 'Screen Setting', 'Attribute', 'Quality and solidity of picks set for teammates while avoiding illegal moving-screen fouls.'],
  ['Offense IQ', 'Offensive Basketball IQ', 'Attribute', 'Shot selection, spacing reads, cutting timing, and turnover avoidance on offense.'],
  ['Defense IQ', 'Defensive Basketball IQ', 'Attribute', 'Anticipation, rotations, passing-lane reads, and smart pick-and-roll coverage choices.'],
  ['Perimeter D', 'Perimeter Defense', 'Attribute', 'Overall ability to contest jump shots and contain scorers outside the paint.'],
  ['Point of Attack D', 'Point-of-Attack Defense', 'Attribute', 'On-ball containment against primary ball-handlers to prevent dribble penetration and blow-bys.'],
  ['Screen Navigation', 'Screen Navigation', 'Attribute', 'Ability to fight over or slip around ball screens without giving up open threes or lanes.'],
  ['Lateral Ability', 'Lateral Quickness', 'Attribute', 'Side-to-side defensive slide speed to stay squared up against quick slashers.'],
  ['Interior D', 'Interior Defense', 'Attribute', 'Strength and positioning to wall off post scorers and defend shots in the paint.'],
  ['Rim Contest', 'Vertical Rim Contest', 'Attribute', 'Ability to alter and lower opponent FG% at the rim without fouling.'],
  ['Help Defense', 'Help & Weak-Side Defense', 'Attribute', 'Timing and awareness on stunt-and-recover rotations and weak-side rim help.'],
  ['Def Discipline', 'Defensive Discipline', 'Attribute', 'Staying down on pump fakes and contesting cleanly without committing reach-in or shooting fouls.'],
  ['Steal', 'Steal Ability', 'Attribute', 'Hand speed and timing for stripping ball-handlers and jumping passing lanes.'],
  ['Block', 'Shot Blocking', 'Attribute', 'Timing, reach, and verticality to reject shots at the rim and on closeouts.'],
  ['Off Rebound', 'Offensive Rebounding', 'Attribute', 'Nose for the ball and timing to crash the glass for second-chance putbacks.'],
  ['Def Rebound', 'Defensive Rebounding', 'Attribute', 'Securing missed opponent shots cleanly to close out defensive possessions.'],
  ['Box Out', 'Box-Out Fundamentals', 'Attribute', 'Holding rebounding position and sealing off opposing crashers when a shot goes up.'],
  ['Speed', 'Open-Court Speed', 'Attribute', 'Top running speed in transition, fast breaks, and recovery chases.'],
  ['Hip Fluidity', 'Hip Fluidity & Agility', 'Attribute', 'Smoothness flipping hips on defense and changing direction sharply without losing momentum.'],
  ['Vertical', 'Vertical Leap', 'Attribute', 'Jumping height for dunks, lobs, rim contests, shot blocks, and high-point rebounds.'],
  ['Strength', 'Physical Strength', 'Attribute', 'Core power for bully-ball drives, holding post position, setting screens, and boxing out.'],
  ['Stamina', 'Stamina & Conditioning', 'Attribute', 'Resistance to in-game fatigue so shooting and defense stay sharp in heavy minutes.'],
  ['Hustle', 'Hustle & Motor', 'Attribute', 'Effort winning 50/50 loose balls, diving on the floor, and making extra-effort plays.'],

  // ===== PLAYER TENDENCIES (ALL 14) =====
  ['3-Point Attempt', '3-Point Volume Tendency', 'Tendency', 'How frequently the player looks to fire from behind the 3-point line.'],
  ['Pull-Up 3 vs Catch & Shoot', 'Pull-Up 3 Tendency', 'Tendency', 'Higher = shoots more self-created pull-up 3s off the dribble; lower = prefers catch-and-shoot 3s.'],
  ['Drive to Rim', 'Rim Drive Tendency', 'Tendency', 'How aggressively the player attacks the paint off the dribble instead of settling for jumpers.'],
  ['Mid-Range Pull-Up', 'Mid-Range Tendency', 'Tendency', 'How often the player looks for pull-up jumpers and floaters in the mid-range area.'],
  ['Post-Up Frequency', 'Post-Up Tendency', 'Tendency', 'How often the player seals defenders on the low block to work out of the post.'],
  ['Pass-First / Playmaking', 'Pass-First Tendency', 'Tendency', 'Higher = prioritizes swinging the ball and creating for teammates over hunting own shots.'],
  ['Draw Foul Craft', 'Foul-Hunting Tendency', 'Tendency', 'How frequently the player uses pump fakes, rip-throughs, and contact to draw whistles.'],
  ['Dunk vs Layup', 'Dunk Frequency', 'Tendency', 'Higher = tries to finish violently above the rim with dunks; lower = favors finesse layups.'],
  ['Pick & Pop vs Roll', 'Pick & Pop Tendency', 'Tendency', 'Higher = pops out to the perimeter for jumpers after setting a screen; lower = rolls hard to the rim.'],
  ['Rescreen Frequency', 'Rescreen Tendency', 'Tendency', 'How often a screener flips angles and resets a second pick when the defender fights through.'],
  ['Shot Contest Aggression', 'Shot Contest Tendency', 'Tendency', 'How aggressively the defender closes out and jumps to challenge shots (higher = tighter contests, slightly more fouls).'],
  ['Rim Protection / Help', 'Rim Deterrence Tendency', 'Tendency', 'How often the defender rotates over from the weak side to challenge drives at the rim.'],
  ['Steal / Passing-Lane Gamble', 'Steal Gamble Tendency', 'Tendency', 'Higher = aggressively reaches and jumps passing lanes (more steals, but higher blow-by and foul risk).'],
  ['Crash Offensive Glass', 'Offensive Glass Tendency', 'Tendency', 'Higher = crashes the boards for offensive rebounds instead of immediately leaking back on defense.'],
];

const GLOSSARY_MAP = new Map();

function normalizeKey(str) {
  return String(str || '')
    .replace(/[▲▼↑↓★•·:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// Register base entries
for (const [term, name, cat, desc] of BASE_ENTRIES) {
  GLOSSARY_MAP.set(normalizeKey(term), { term, name, cat, desc });
  const nameKey = normalizeKey(name);
  if (!GLOSSARY_MAP.has(nameKey)) {
    GLOSSARY_MAP.set(nameKey, { term, name, cat, desc });
  }
}

// Register all 15 Personality Traits directly from personalityEngine
for (const def of Object.values(PERSONALITY_TRAITS)) {
  if (!def?.label) continue;
  const entry = {
    term: def.label,
    name: `${def.label} (${def.group})`,
    cat: 'Personality',
    desc: `${def.desc} High: ${def.highLabel}. Low: ${def.lowLabel}.`,
  };
  GLOSSARY_MAP.set(normalizeKey(def.label), entry);
}

// Register all 10 Referee Traits directly from refereeEngine
for (const def of REF_TRAIT_DEFS) {
  if (!def?.label) continue;
  const entry = {
    term: def.short || def.label,
    name: def.label,
    cat: 'Officials',
    desc: def.desc,
  };
  GLOSSARY_MAP.set(normalizeKey(def.label), entry);
  if (def.short && !EXACT_CASE_ENTRIES[def.short]) {
    GLOSSARY_MAP.set(normalizeKey(def.short), entry);
  }
}

// Clean raw element text and look up glossary description
export function lookupStatGlossary(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  const stripped = rawText.replace(/[▲▼↑↓]/g, '').trim();
  if (!stripped || stripped.length > 48) return null;

  // 1. Exact-case match first (distinguishes Grd = Grade vs GRD = Grudge Memory)
  if (EXACT_CASE_ENTRIES[stripped]) {
    return EXACT_CASE_ENTRIES[stripped];
  }

  // 2. Normalized full-string match
  const norm = normalizeKey(stripped);
  if (!norm) return null;
  if (GLOSSARY_MAP.has(norm)) {
    return GLOSSARY_MAP.get(norm);
  }

  // 3. Handle compact stat pills/chips like "POT 88", "OVR 92", "CHAL 1", "TRB% 14.2%", "TS% 61%", "ACC 84"
  const leadingMatch = stripped.match(/^([A-Za-z0-9+/%\-]+(?:\s+[A-Za-z0-9+/%\-]+)?)\s+[-+]?\d/);
  if (leadingMatch) {
    const token = leadingMatch[1].trim();
    if (EXACT_CASE_ENTRIES[token]) return EXACT_CASE_ENTRIES[token];
    const tNorm = normalizeKey(token);
    if (GLOSSARY_MAP.has(tNorm)) return GLOSSARY_MAP.get(tNorm);
  }

  // 4. Handle trailing value or suffix like "FG 8-14" or "Heat 72"
  const firstWord = stripped.split(/[\s:·]/)[0];
  if (firstWord && firstWord.length >= 2 && firstWord.length <= 10 && firstWord !== stripped) {
    // Only match first word when followed by a number or percentage (avoids false positives on normal sentences!)
    const rest = stripped.slice(firstWord.length).trim();
    if (/^[-+]?\d/.test(rest)) {
      if (EXACT_CASE_ENTRIES[firstWord]) return EXACT_CASE_ENTRIES[firstWord];
      const fwNorm = normalizeKey(firstWord);
      if (GLOSSARY_MAP.has(fwNorm)) return GLOSSARY_MAP.get(fwNorm);
    }
  }

  return null;
}

export function getAllGlossaryKeys() {
  return [...Object.keys(EXACT_CASE_ENTRIES), ...GLOSSARY_MAP.keys()];
}
