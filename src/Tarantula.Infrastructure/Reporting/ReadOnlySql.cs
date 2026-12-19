using System.Collections;
using System.Collections.Concurrent;
using System.Reflection;
using System.Text.RegularExpressions;
using Microsoft.SqlServer.TransactSql.ScriptDom;
namespace Tarantula.Infrastructure.Reporting;

/// <summary>A deliberately small read-only AST language. Unknown syntax is denied, never guessed.</summary>
internal static partial class ReadOnlySql
{
    private static readonly HashSet<string> Nodes=new(StringComparer.Ordinal){
        "TSqlScript","TSqlBatch","SelectStatement","QuerySpecification","Identifier","SchemaObjectName","NamedTableReference","FromClause","WhereClause",
        "BooleanComparisonExpression","ColumnReferenceExpression","MultiPartIdentifier","ScalarSubquery","BooleanBinaryExpression","BooleanParenthesisExpression","BooleanNotExpression","BooleanIsNullExpression","InPredicate","LikePredicate",
        "IntegerLiteral","NumericLiteral","RealLiteral","StringLiteral","NullLiteral","VariableReference","FunctionCall","SelectScalarExpression","SelectStarExpression","IdentifierOrValueExpression","ParenthesisExpression","BinaryExpression","UnaryExpression",
        "OrderByClause","ExpressionWithSortOrder","TopRowFilter","GroupByClause","ExpressionGroupingSpecification","HavingClause","QualifiedJoin","UnqualifiedJoin","JoinParenthesisTableReference","QueryDerivedTable","BinaryQueryExpression","QueryParenthesisExpression","OffsetClause",
        "SearchedCaseExpression","SimpleCaseExpression","SearchedWhenClause","SimpleWhenClause","CastCall","ConvertCall","TryCastCall","TryConvertCall","SqlDataTypeReference","WithCtesAndXmlNamespaces","CommonTableExpression"
    };
    private static readonly HashSet<string> Functions=new(StringComparer.OrdinalIgnoreCase){"COUNT","COUNT_BIG","SUM","MIN","MAX","AVG","COALESCE","ISNULL","NULLIF","CONCAT","LOWER","UPPER","LTRIM","RTRIM","TRIM","LEN","LEFT","RIGHT","SUBSTRING","REPLACE","ABS","ROUND","CEILING","FLOOR","POWER","DATEADD","DATEDIFF","DATEDIFF_BIG","DATEPART","YEAR","MONTH","DAY","GETUTCDATE","SYSUTCDATETIME","GETDATE","EOMONTH"};
    private static readonly ConcurrentDictionary<Type,PropertyInfo[]> Children=new();
    [GeneratedRegex(@"\A[A-Za-z_][A-Za-z0-9_]{0,63}\z",RegexOptions.CultureInvariant)]
    private static partial Regex ParameterName();
    public static string? Compile(string? sql,IReadOnlyCollection<string> schemas,IReadOnlyCollection<string> tables,IReadOnlyCollection<string> parameters,int limit)
    {
        if(string.IsNullOrWhiteSpace(sql)||sql.Length>12000||limit is <1 or >1000||parameters.Count>20||parameters.Any(name=>!ParameterName().IsMatch(name)||name.StartsWith("__tk_",StringComparison.OrdinalIgnoreCase))||parameters.Distinct(StringComparer.OrdinalIgnoreCase).Count()!=parameters.Count||schemas.Count is <1 or >10)return null;
        var parser=new TSql160Parser(true);var tokens=parser.GetTokenStream(new StringReader(sql),out var lexicalErrors);
        if(lexicalErrors.Count>0||tokens.Count>2048)return null;
        var depth=0;foreach(var token in tokens){if(token.TokenType==TSqlTokenType.LeftParenthesis&&++depth>32)return null;if(token.TokenType==TSqlTokenType.RightParenthesis)--depth;}
        var fragment=parser.Parse(tokens,out var errors);
        if(errors.Count>0||fragment is not TSqlScript script||script.Batches.Count!=1||script.Batches[0].Statements.Count!=1||script.Batches[0].Statements[0] is not SelectStatement select)return null;
        var ctes=select.WithCtesAndXmlNamespaces?.CommonTableExpressions.Select(item=>item.ExpressionName.Value).ToHashSet(StringComparer.Ordinal)??new HashSet<string>(StringComparer.Ordinal);
        if(ctes.Count>5)return null;
        var allowedSchemas=schemas.ToHashSet(StringComparer.Ordinal);var allowedTables=tables.ToHashSet(StringComparer.Ordinal);var used=new HashSet<string>(StringComparer.Ordinal);
        var seen=new HashSet<TSqlFragment>(ReferenceEqualityComparer.Instance);var pending=new Stack<(TSqlFragment Node,int Depth)>();pending.Push((fragment,0));var sourceCount=0;
        while(pending.TryPop(out var entry))
        {
            var (node,level)=entry;if(level>128)return null;
            if(!seen.Add(node))continue;
            if(!Nodes.Contains(node.GetType().Name))return null;
            if(node is NamedTableReference table)
            {
                if(++sourceCount>10||table.TableHints.Count!=0||table.TableSampleClause is not null)return null;
                var ids=table.SchemaObject.Identifiers;
                if(ids.Count==1){if(!ctes.Contains(ids[0].Value))return null;}
                else if(ids.Count!=2||!allowedSchemas.Contains(ids[0].Value)||!allowedTables.Contains(ids[0].Value+"."+ids[1].Value))return null;
            }
            if(node is FunctionCall function&&(function.CallTarget is not null||!Functions.Contains(function.FunctionName.Value)))return null;
            if(node is VariableReference variable){var name=variable.Name.TrimStart('@');if(variable.Name.StartsWith("@@",StringComparison.Ordinal)||!parameters.Contains(name,StringComparer.Ordinal))return null;used.Add(name);}
            if(node.GetType().GetProperty("Into")?.GetValue(node) is not null)return null;
            foreach(var property in Children.GetOrAdd(node.GetType(),type=>type.GetProperties().Where(property=>property.CanRead&&property.GetIndexParameters().Length==0&&property.Name!="ScriptTokenStream"&&(typeof(TSqlFragment).IsAssignableFrom(property.PropertyType)||typeof(IEnumerable).IsAssignableFrom(property.PropertyType)&&property.PropertyType!=typeof(string))).ToArray()))
            {
                var value=property.GetValue(node);
                if(value is TSqlFragment child)pending.Push((child,level+1));
                else if(value is IEnumerable children)foreach(var item in children)if(item is TSqlFragment descendant)pending.Push((descendant,level+1));
            }
        }
        if(!used.SetEquals(parameters))return null;
        new Sql160ScriptGenerator(new SqlScriptGeneratorOptions{IncludeSemicolons=false}).GenerateScript(select,out var statement);
        return "SET DEADLOCK_PRIORITY LOW; SET LOCK_TIMEOUT 2000; SET QUERY_GOVERNOR_COST_LIMIT 100; "+statement.Trim().TrimEnd(';')+" OPTION (MAXDOP 1, MAXRECURSION 100);";
    }
}
