import { randomUUID } from 'node:crypto';
import { computeDeterministicMatch } from './matching.mjs';

const MATCH_THRESHOLD = 58;

export function createReportMatcher(db, notifyParticipants) {
  const findOppositeReportsStmt = db.prepare(`
    SELECT * FROM reports
    WHERE type = ? AND user_id != ? AND status = 'Active Search'
    ORDER BY created_at DESC
    LIMIT 100
  `);

  const insertMatchStmt = db.prepare(`
    INSERT INTO matches (
      id, lost_report_id, found_report_id, lost_user_id, found_user_id,
      overall_score, category_score, text_score, location_score, time_score,
      distance_label, time_delta_label, highlights_json, status, created_at, image_score
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Verification', ?, ?)
    ON CONFLICT(lost_report_id, found_report_id) DO NOTHING
  `);

  return function matchReport(newReport) {
    const oppositeType = newReport.type === 'lost' ? 'found' : 'lost';
    const candidates = findOppositeReportsStmt.all(oppositeType, newReport.user_id);

    let createdCount = 0;
    for (const candidate of candidates) {
      const lostReport = newReport.type === 'lost' ? newReport : candidate;
      const foundReport = newReport.type === 'found' ? newReport : candidate;
      const result = computeDeterministicMatch(lostReport, foundReport);

      if (result.eligible && result.overallScore >= MATCH_THRESHOLD) {
        const matchId = `mat_${randomUUID()}`;
        const insertion = insertMatchStmt.run(
          matchId,
          lostReport.id,
          foundReport.id,
          lostReport.user_id,
          foundReport.user_id,
          result.overallScore,
          result.categoryScore,
          result.textScore,
          result.locationScore,
          result.timeScore,
          result.distanceLabel,
          result.timeDeltaLabel,
          JSON.stringify(result.highlights),
          new Date().toISOString(),
          result.imageScore
        );
        if (insertion.changes === 0) continue;
        notifyParticipants(
          { lost_user_id: lostReport.user_id, found_user_id: foundReport.user_id },
          matchId, 'match', 'Possible match found',
          'Foundly found a candidate for one of your reports.', `/matches?match=${matchId}`
        );
        createdCount += 1;
      }
    }
    return createdCount;
  };
}
