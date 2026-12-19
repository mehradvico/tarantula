using Microsoft.Data.SqlClient;
namespace Tarantula.Infrastructure.Reporting;
internal static class ReadOnlySqlIdentity
{
    public static async Task<bool> VerifyAsync(SqlConnection connection,CancellationToken ct)
    {
        // Inspect effective permissions, including grants on objects outside the selected schema.
        // ApplicationIntent alone does not enforce readonly and is never used as evidence.
        const string text="""
            SELECT CASE WHEN IS_SRVROLEMEMBER('sysadmin')=1 OR IS_MEMBER('db_owner')=1 OR IS_MEMBER('db_datawriter')=1
              OR IS_MEMBER('db_ddladmin')=1 OR IS_MEMBER('db_securityadmin')=1 OR IS_MEMBER('db_accessadmin')=1
              OR EXISTS(SELECT 1 FROM sys.fn_my_permissions(NULL,'SERVER') WHERE permission_name NOT IN
                ('CONNECT SQL','VIEW ANY DATABASE','VIEW SERVER STATE','VIEW SERVER PERFORMANCE STATE','VIEW ANY DEFINITION'))
              OR EXISTS(SELECT 1 FROM sys.fn_my_permissions(NULL,'DATABASE') WHERE permission_name NOT IN
                ('CONNECT','SELECT','VIEW DEFINITION','VIEW DATABASE STATE','VIEW DATABASE PERFORMANCE STATE','VIEW CHANGE TRACKING','REFERENCES','VIEW ANY COLUMN ENCRYPTION KEY DEFINITION','VIEW ANY COLUMN MASTER KEY DEFINITION'))
              OR EXISTS(SELECT 1 FROM sys.schemas s CROSS APPLY sys.fn_my_permissions(QUOTENAME(s.name),'SCHEMA') p WHERE p.permission_name NOT IN ('SELECT','VIEW DEFINITION','VIEW CHANGE TRACKING','REFERENCES'))
              OR EXISTS(SELECT 1 FROM sys.objects o CROSS APPLY sys.fn_my_permissions(QUOTENAME(SCHEMA_NAME(o.schema_id))+'.'+QUOTENAME(o.name),'OBJECT') p
                WHERE o.is_ms_shipped=0 AND p.permission_name NOT IN ('SELECT','VIEW DEFINITION','VIEW CHANGE TRACKING','REFERENCES','VIEW ANY COLUMN ENCRYPTION KEY DEFINITION','VIEW ANY COLUMN MASTER KEY DEFINITION'))
              THEN 1 ELSE 0 END
            """;
        using var command=new SqlCommand(text,connection){CommandTimeout=10};
        return Convert.ToInt32(await command.ExecuteScalarAsync(ct),System.Globalization.CultureInfo.InvariantCulture)==0;
    }
}
