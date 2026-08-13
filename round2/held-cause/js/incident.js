/* THE HELD CAUSE — incident.js
 * The single hand-authored, finite mishap, plus the pure keepsake sealer.
 *
 * There is exactly ONE incident. It is not generated, not seeded, not
 * branching. Amending it does not produce a better outcome — it produces a
 * different one, and both halves are kept.
 *
 * DOM-free. Runs in node (selftest) and the browser.
 */
(function (global) {
  'use strict';

  var HC = global.HeldCause = global.HeldCause || {};

  /* ---------------------------------------------------------------- the mishap
   * Bloopy tunes a resonance pin. He held it while it was still ringing and
   * wound it one turn too far. The pin let go. He fell.
   *
   * The cause he can amend is not "wind less" — it is WHEN HE LET GO.
   * ------------------------------------------------------------------------ */
  var INCIDENT = {
    id: 'HC-0447',
    prop: 'RESONANCE PIN, BRASS, ONE (1)',
    title: 'THE OVERTIGHTENED C',
    // three frozen frames: what he held / what he tried / what went wrong
    frames: [
      {
        key: 'held',
        slug: 'FRAME 01 — HELD',
        caption: 'Subject holding pin. Pin still ringing.',
        detail: 'Both hands full. No free hand to catch with.'
      },
      {
        key: 'tried',
        slug: 'FRAME 02 — ATTEMPTED',
        caption: 'Third wind applied past the witness mark.',
        detail: 'Tension exceeded what a ringing pin will take.'
      },
      {
        key: 'wentWrong',
        slug: 'FRAME 03 — OUTCOME',
        caption: 'Pin released. Subject followed it down.',
        detail: 'No harm recorded. Some dignity unaccounted for.'
      }
    ],
    /* The two halves are deliberately EQUAL: same running time, same number of
     * staged lines, same kind of small comic cost. Neither is the good one.
     * The original ends the note too early; the amendment never ends it. */
    original: {
      cause: 'HELD ON THROUGH THE THIRD WIND.',
      outcome: 'THE PIN LET GO FIRST. THE NOTE STOPPED ON ITS WAY DOWN.',
      // pet states used for the re-enactment, in order
      beats: [
        { at: 0, pet: 'falling', note: 'the drop' },
        { at: 1440, pet: 'splat', note: 'the landing' }
      ],
      durationMs: 5000,
      stage: [
        { at: 0, line: 'RE-ENACTING FROM THE RECORDED CAUSE' },
        { at: 1200, line: 'THE THIRD WIND GOES ON A LITTLE TOO LONG' },
        { at: 2600, line: 'THE PIN LEAVES. HE GOES WITH IT, STILL HOLDING' },
        { at: 4000, line: 'HE IS FINE. THE NOTE IS THE PART THAT DID NOT SURVIVE' }
      ]
    },
    /* The amendment is assembled one clause per detent. Rotating the ring does
     * not choose between options — it composes a single sentence. */
    clauses: [
      'LET GO',
      'A BREATH EARLIER,',
      'WHILE IT WAS STILL SINGING.'
    ],
    alternate: {
      cause: 'LET GO A BREATH EARLIER, WHILE IT WAS STILL SINGING.',
      outcome: 'THE PIN LANDED FLAT AND KEPT THE NOTE. IT HAS NOT STOPPED SINCE.',
      beats: [
        { at: 0, pet: 'cool', note: 'the release' }
      ],
      durationMs: 5000,
      // caption staging across the 5s watch — same count and cadence as the original
      stage: [
        { at: 0, line: 'RESIMULATING FROM THE AMENDED CAUSE' },
        { at: 1200, line: 'THE PIN LEAVES HIS HANDS A BREATH EARLY' },
        { at: 2600, line: 'IT LANDS FLAT. THE NOTE CARRIES ON WITHOUT HIM' },
        { at: 4000, line: 'HE IS FINE. THE NOTE IS THE PART THAT WILL NOT STOP' }
      ]
    }
  };

  /* -------------------------------------------------------------- determinism
   * FNV-1a. Small, stable, and identical in node and every browser.
   * ------------------------------------------------------------------------ */
  function hash(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h >>> 0;
  }

  /* Vocabulary for the sealed pair. Nothing here ranks anything — these are
   * filing names, not grades. */
  var ADJ = ['QUIET', 'BRASS', 'PATIENT', 'SHORT', 'HONEST', 'LATE', 'SOFT', 'PLAIN'];
  var NOUN = ['EXHIBIT', 'RECORD', 'CUTTING', 'IMPRESSION', 'TRANSCRIPT', 'CAST'];

  /**
   * Pure. Same input -> byte-identical output, forever.
   * @param {{incidentId:string, dwell:number, detents:number}} amendment
   */
  function sealKeepsake(amendment) {
    amendment = amendment || {};
    var id = amendment.incidentId || INCIDENT.id;
    var dwell = Math.max(0, Math.min(5, amendment.dwell | 0));
    var detents = Math.max(0, Math.min(3, amendment.detents | 0));

    var key = id + '|d' + dwell + '|c' + detents;
    var h = hash(key);
    var adj = ADJ[h % ADJ.length];
    var noun = NOUN[(h >>> 5) % NOUN.length];
    var serial = ('000' + (h % 977)).slice(-3);

    // hue is texture, not score: dwell tints the card stock
    var hue = (28 + dwell * 17) % 360;

    return {
      key: key,
      id: id + '/' + serial,
      name: 'THE ' + adj + ' ' + noun,
      dwell: dwell,
      detents: detents,
      hue: hue,
      left: {
        label: 'WHAT HAPPENED',
        cause: INCIDENT.original.cause,
        outcome: INCIDENT.original.outcome,
        beats: INCIDENT.original.beats,
        durationMs: INCIDENT.original.durationMs
      },
      right: {
        label: 'WHAT NEARLY HAPPENED',
        cause: INCIDENT.alternate.cause,
        outcome: INCIDENT.alternate.outcome,
        beats: INCIDENT.alternate.beats,
        durationMs: INCIDENT.alternate.durationMs
      }
    };
  }

  /** The amended sentence assembled from however many detents were passed. */
  function amendedCause(detents) {
    var n = Math.max(0, Math.min(3, detents | 0));
    return INCIDENT.clauses.slice(0, n).join(' ');
  }

  HC.INCIDENT = INCIDENT;
  HC.hash = hash;
  HC.sealKeepsake = sealKeepsake;
  HC.amendedCause = amendedCause;

  if (typeof module === 'object' && module.exports) { module.exports = HC; }
})(typeof globalThis !== 'undefined' ? globalThis : this);
