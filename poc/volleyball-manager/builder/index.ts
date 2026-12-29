// Public surface of the Volleyball Manager builder POC.
export { autoBuild, rollSeed, fitOfCharacter, ratingFromFit, verifyCharacter, toSimPlayer, finaliseCharacter } from './autoBuild';
export type { AutoBuildOptions } from './autoBuild';
export { suggestPositions, assignSlots, generateSchool, studentSeeds, verifyTeam, hungarian, DEFAULT_QUOTAS, STARTERS, STRENGTH_RULES } from './squad';
export type { Quotas, StudentFit, PositionSuggestion, SuggestOptions, School, SchoolOptions, SchoolPlayerRecord, SchoolSummary } from './squad';
export { playerName, familyName, givenName, schoolName } from './names';
export { POSITION_PROFILES, ARCHETYPES, STAT_MOVER_IDS, FLAVOUR_IDS, EXCLUSIVE_GROUPS, resolveProfile } from './profiles';
export { naiveBuild, randomBuild, greedyBuild } from './baselines';
export * from './types';
