/* OPTIONAL TABLE MUST ALREADY EXIST with the exact reviewed schema and unique PaymentId.
   Prefer marketing-financial-install-owner.sql: it chooses a typed empty helper when absent,
   validates prerequisites and reader rights transactionally. Rerun that owner installer after
   adding the optional table: table presence alone does not replace a previously installed empty helper.
   Never execute this standalone example on a database without PaymentAnalyticsContexts. */
CREATE OR ALTER VIEW tarantula.MarketingPaymentContexts AS
SELECT context.PaymentId,context.SessionId,context.AnonymousId,context.Consent FROM dbo.PaymentAnalyticsContexts context
WHERE context.Consent IN (2,3) AND LEN(context.SessionId)=34 AND LEN(context.AnonymousId)=34
    AND LEFT(context.SessionId,2) COLLATE Latin1_General_100_BIN2='s_'
    AND LEFT(context.AnonymousId,2) COLLATE Latin1_General_100_BIN2='a_'
    AND SUBSTRING(context.SessionId,3,32) COLLATE Latin1_General_100_BIN2 NOT LIKE '%[^0-9a-f]%'
    AND SUBSTRING(context.AnonymousId,3,32) COLLATE Latin1_General_100_BIN2 NOT LIKE '%[^0-9a-f]%'
    AND SUBSTRING(context.SessionId,3,32)<>REPLICATE('0',32) AND SUBSTRING(context.AnonymousId,3,32)<>REPLICATE('0',32)
    AND context.ObservedAtUtc>=DATEADD(minute,-30,context.CapturedAtUtc)
    AND context.ObservedAtUtc<=DATEADD(second,60,context.CapturedAtUtc)
    AND (SELECT COUNT_BIG(*) FROM dbo.PaymentAnalyticsContexts duplicate WHERE duplicate.PaymentId=context.PaymentId)=1;
GO
