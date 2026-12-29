// Prints the position profiles / value tables / archetypes as markdown (used to refresh README.md).
import { SKILL_STAT_NAMES } from '../../../../src/types';
import { ABILITY_MAP } from '../../../../src/data/abilities';
import { ARCHETYPES, POSITION_PROFILES, resolveProfile } from '../profiles';
import { POSITIONS } from '../types';

const out: string[] = [];
out.push('| Stat | ' + POSITIONS.join(' | ') + ' |', '|---|' + POSITIONS.map(() => '---').join('|') + '|');
for (const [i, s] of SKILL_STAT_NAMES.entries()) out.push(`| ${s} | ${POSITIONS.map((p) => resolveProfile(p).w[i].toFixed(2)).join(' | ')} |`);
out.push(`| Spike reach (per 10 cm) | ${POSITIONS.map((p) => POSITION_PROFILES[p].reachWeights.spike).join(' | ')} |`);
out.push(`| Block reach (per 10 cm) | ${POSITIONS.map((p) => POSITION_PROFILES[p].reachWeights.block).join(' | ')} |`);
out.push(`| Stamina floor | ${POSITIONS.map((p) => POSITION_PROFILES[p].staminaFloor).join(' | ')} |`, '');
for (const p of POSITIONS) {
  out.push(`**${p} - ${POSITION_PROFILES[p].label}.** Physical rule: ${POSITION_PROFILES[p].physicalRule}`, '');
  out.push('| Ability | Tier I cost | value per tier |', '|---|---|---|');
  for (const [id, values] of Object.entries(POSITION_PROFILES[p].abilityValues)) out.push(`| ${ABILITY_MAP[id].name} | ${ABILITY_MAP[id].baseCost} AP | ${values.join(' / ')} |`);
  out.push('');
}
out.push('| Archetype | stat weight multipliers | reach multipliers | ability value multipliers |', '|---|---|---|---|');
for (const [id, a] of Object.entries(ARCHETYPES)) {
  const kv = (o: Record<string, number | undefined>) => Object.entries(o).map(([k, v]) => `${ABILITY_MAP[k]?.name ?? k} x${v}`).join(', ') || '-';
  out.push(`| ${id} | ${kv(a.statMult)} | ${kv(a.reachMult)} | ${kv(a.abilityMult)} |`);
}
console.log(out.join('\n'));
