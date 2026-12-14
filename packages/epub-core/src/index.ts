export { EpubBook, EpubError, openEpub } from "./book";
export type { BookMetadata, EpubErrorCode, TocEntry } from "./book";
export { exportTranslatedEpub } from "./export";
export type { ExportOptions, ExportResult } from "./export";
export { matchesMarkers } from "./markers";
export { resolveHref, splitHref } from "./paths";
export { applyTranslation, segmentDocument } from "./segments";
export type { Segment, SegmentTranslation } from "./segments";
export { parseXml, serializeXml } from "./xml";
