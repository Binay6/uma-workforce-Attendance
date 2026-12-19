/**
 * FILE GUIDE: Request submission and manager review handlers. Validate dates and overlap; verify
 * assigned-store scope and pending status before a review. Existing attendance is changed
 * only by its dedicated correction flow.
 */

import { Request } from '../models.js';
import { assertManaged, fail, scope } from '../security.js';
import { trim } from '../utils/input.js';
import { DAY_MS, dayKey, validDate } from '../rules.js';

/** Show own requests or the staff member’s permitted scope. */
export const listRequests = async (req, res) =>
  res.json(
    await Request.find(await scope(req))
      .populate('employee', 'employeeId name')
      .populate('reviewedBy', 'name')
      .sort('-createdAt')
      .limit(1000).lean().then(rows => rows.map(r => ({ ...r, kind: r.kind === 'week-off' ? 'leave' : r.kind }))),
  );

/** Validate request dates, type and reason; correction requests cover one attendance date. */
export const createRequest = async (req, res) => {
  const { kind, from, to } = req.body,
    reason = trim(req.body.reason, 500);

  if (
    !['leave', 'correction', 'half-day'].includes(kind) ||
    !validDate(from) ||
    !validDate(to) ||
    from > to ||
    !reason
  )
    fail(400, 'Choose a valid request type, dates and reason.');

  if ((req.user.joiningDate && from < req.user.joiningDate) || (req.user.leavingDate && to > req.user.leavingDate))
    fail(400, 'Request dates must be within employment.');

  if ((Date.parse(to) - Date.parse(from)) / DAY_MS > 366) fail(400, 'Date range too long.');

  if (['correction','half-day'].includes(kind) && (from !== to || from > dayKey()))
    fail(400, 'Submit one current or past date per attendance correction.');
  // Catch duplicate/overlapping requests before creation. The review save is
  // independently protected by optimistic concurrency.

  if (
    await Request.exists({
      employee: req.user._id,
      kind: kind === 'leave' ? { $in: ['leave', 'week-off'] } : kind,
      status: { $in: ['pending', 'approved'] },
      from: { $lte: to },
      to: { $gte: from },
      ...(kind === 'correction' ? { status: 'pending' } : {}),
    })
  ) {
    fail(409, 'An overlapping request of this type already exists.');
  }

  res.status(201).json(await Request.create({ employee: req.user._id, kind, from, to, reason }));
};

/** An admin or assigned manager can decide once. Optimistic concurrency protects simultaneous decisions. */
export const reviewRequest = async (req, res) => {
  const r = await Request.findById(req.params.id);

  if (!r) fail(404, 'Request not found.');

  await assertManaged(req, r.employee);

  if (r.status !== 'pending') fail(409, 'Request has already been reviewed.');

  const { status } = req.body;

  if (!['approved', 'rejected'].includes(status)) fail(400, 'Invalid review decision.');

  const reviewNote = trim(req.body.note, 500);

  if ((status === 'rejected' || r.kind === 'correction') && !reviewNote)
    fail(400, 'Record a reason in the review note.');

  Object.assign(r, { status, reviewNote, reviewedBy: req.user._id, reviewedAt: new Date() });

  await r.save();

  res.json(r);
};
