# BI CSV/XLSX exports implementation plan

> Execute inline with superpowers:executing-plans. User explicitly requires source-only changes: do not run builds, compilation, restore, automated tests or deployments. The user will run verification. Preserve all existing changes and running localhost3001.

Goal: add bounded private CSV and actual XLSX downloads to the existing BI aggregate report API. This advances M10; PDF, restricted sharing and the remaining phases stay open.

Architecture: Application owns export contracts/auth-first handler, reusing GetBiReportHandler for project scope, approved source/query and eligible-Vendor rules. Infrastructure renders byte-bounded CSV and a minimal macro-free SpreadsheetML ZIP without an additional package. API authenticates before JSON parsing, uses the existing two-permit BI limiter, returns attachment/no-store/nosniff plus explicit truncation/generated-time headers.

Constraints: existing1000row/6column query limits; at most4096UTF16units/cell;4MiB file and aggregate uncompressed XML quota; cancellation during generation. CSV quotes fields, escapes quotes, protects formula-like text and preserves long integer precision as text. XLSX uses inline strings (no formula/URL relationships), exact text for integers over15digits, XML-escaped content with literal OpenXML escape protection, frozen header/filter, locale-dependent RTL and a separate metadata sheet including truncation. Missing data/source errors stay errors, not empty-success exports. Labels fa/en, business values unchanged. No production writes, DDL or synthetic telemetry.

Files: Application/Reporting/BiExportContracts.cs,GetBiExport.cs; Infrastructure/Reporting/BiExportRenderer.cs,BiCsvExport.cs,BiXlsxExport.cs,ExportByteBudget.cs; Api/Endpoints/BiExportEndpoints.cs; both DI lists and Program.cs. Add focused test source for auth/project/format, XML package/precision/formula/control/quota/cancellation and HTTP metadata, but do not execute it. Docs record source-only/unverified/unpublished state.

Scope ruling: automatic approval review rejected stopping the Nuxt watcher because the user requested localhost3001 remain open. Do not retry that action or change console files that would trigger its watcher. Work only in the backend/docs/scripts paths outside console; UI download controls can be integrated after the user stops or rebuilds their watcher. Previous remote-panel-build work remains unexecuted after the user's no-build instruction.

- [x] Write contracts, auth-first handler and exporter sources; no execution.
- [x] Wire the private endpoint, DI and bounded response metadata; no execution.
- [x] Write focused tests for the user and perform only read-only code review; no execution.
- [x] Document usage, pending UI/publication and remaining criteria; do not inflate coverage based on unverified code.

References: Microsoft SpreadsheetML structure https://learn.microsoft.com/en-us/office/open-xml/spreadsheet/structure-of-a-spreadsheetml-document ; ST_Xstring https://learn.microsoft.com/en-us/openspecs/office_standards/ms-oe376/bd0aa042-434a-4ca7-b25f-4e1fd25a954d .

Static review bi_export_source_review found a P2 missing Content-Type guard; corrected source and added regression test source only. No automated verification executed. No claim of passing build or production completion. UI integration remains deferred by the watcher/no-build constraints.
