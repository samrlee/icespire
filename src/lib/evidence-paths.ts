import type { ResolvedEvidenceClaim } from './provenance';

const bean = 'bean-hootwhistle';
const shrine = { [bean]: [50, 169], rut: [99, 52], sage: [301, 52], thom: [200, 169], dax: [350, 169] };
const backToBean = 'M159 169H92';

interface Report {
  claimId: string;
  label: string;
  account: string;
  limit: string;
  positions: Record<string, number[]>;
  // Each stage is simultaneous. A joint account is one telling, not
  // individual conversations between every witness and every recipient.
  stages: string[][];
  arrows: string[];
}

// The recipients on a claim are the union of several tellings. In
// particular, Dax heard the first count before the others came in.
const reports: Report[] = [
  {
    claimId: 'shrine-counts', label: 'Bean’s count',
    account: 'Bean saw seven orcs from the west. Thom passed her count to Dax by sending stone.',
    limit: 'Thom was still waiting to hear from Rut and Sage.',
    positions: shrine, stages: [[bean], ['thom'], ['dax']],
    arrows: ['M91 169H158', 'M241 169H308'],
  },
  {
    claimId: 'shrine-counts', label: 'Rut’s count',
    account: 'Rut answered Thom with seven squeaks. Once all three scouts had reported, Thom took the combined count to Bean.',
    limit: 'Thom had already answered Dax before Rut gave his count.',
    positions: shrine, stages: [['rut'], ['thom'], [bean]],
    arrows: ['M126 83L172 137', backToBean],
  },
  {
    claimId: 'shrine-counts', label: 'Sage’s count',
    account: 'Sage counted seven orcs from the eastern wall. Hers was the third count Thom heard. He took all three back to Bean.',
    limit: 'Whether any of the scouts counted the sentry is unclear.',
    positions: shrine, stages: [['sage'], ['thom'], [bean]],
    arrows: ['M274 83L228 137', backToBean],
  },
  {
    claimId: 'shrine-ogres', label: 'Two ogres',
    account: 'Sage spotted two ogres in a second courtyard. She told Thom, who told Bean.',
    limit: 'Thom had already spoken to Dax. No one is recorded telling Dax about the ogres.',
    positions: shrine, stages: [['sage'], ['thom'], [bean]],
    arrows: ['M274 83L228 137', backToBean],
  },
  {
    claimId: 'shrine-counts', label: 'The tower',
    account: 'Thom’s message reached Sage on the tower. He told her of another fourteen orcs on the far side.',
    limit: 'The final positions of the other orcs remain unknown.',
    positions: shrine, stages: [['thom'], ['sage']],
    arrows: ['M227 138L273 84'],
  },
  {
    claimId: 'temple-explosion', label: 'The statue',
    account: 'Dax and Hamish went in after the blast. Thom held up the emerald and told them how the statue had burst.',
    limit: 'Sage stayed outside with Rut. The account names no one else Thom told.',
    positions: { thom: [86, 108], dax: [303, 52], hamish: [303, 169] },
    stages: [['thom'], ['dax', 'hamish']],
    arrows: ['M126 97Q196 65 261 54', 'M126 119Q196 154 261 166'],
  },
  {
    claimId: 'exchange-townmaster', label: 'Thornton',
    account: 'Only Thom and Bean heard Thornton say she meant to replace Harbin. They told the rest of the party at the inn.',
    limit: 'Rut heard the account at the inn. He had missed Thornton’s speech in the office.',
    positions: {
      thom: [50, 52], [bean]: [50, 169], dax: [222, 52], rut: [316, 52],
      barnaby: [178, 169], hamish: [270, 169], sage: [362, 169],
    },
    stages: [['thom', bean], ['dax', 'rut', 'barnaby', 'hamish', 'sage']],
    arrows: ['M91 52Q115 52 115 109M91 169Q115 169 115 109H157'],
  },
];

export function evidencePaths(claims: readonly ResolvedEvidenceClaim[]) {
  return reports.map(report => {
    const claim = claims.find(claim => claim.id === report.claimId);
    const people = report.stages.flat();
    const recipients = report.stages.slice(1).flat();
    const tellings = recipients.map(id => claim?.tellings.find(telling =>
      telling.recipients.some(character => character.id === id)));
    const citation = tellings[0]?.citation;
    if (!claim || !citation || !people.every(id => claim.recordedFor.includes(id)) ||
        !tellings.every(telling => telling?.citation.href === citation.href)) {
      throw new Error(`Review the recorded tellings for ${report.label} in ${report.claimId}`);
    }
    const witnesses = claim.witnesses?.filter(person => report.stages[0].includes(person.id)).map(person => person.id) ?? [];
    return { ...report, people, witnesses, recipients, citation };
  });
}
