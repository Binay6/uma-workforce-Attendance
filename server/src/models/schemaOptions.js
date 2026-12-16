/**
 * FILE GUIDE: Shared Mongoose document options. Timestamps aid history; optimistic concurrency detects
 * competing document saves instead of silently losing updates.
 */

// Optimistic concurrency makes document.save() fail rather than overwrite a
// competing update. Unique database indexes protect creation-time invariants.
export const schemaOptions = { timestamps: true, optimisticConcurrency: true };
