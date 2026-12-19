using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Tarantula.Application.Abstractions;

namespace Tarantula.Ingest.Api.Tests;

public sealed class JourneyApiTests(CollectApiTests.Factory factory) : IClassFixture<CollectApiTests.Factory>
{
    [Theory]
    [InlineData(null, HttpStatusCode.Unauthorized)]
    [InlineData("tk_dev_local_only", HttpStatusCode.Unauthorized)]
    [InlineData("rk_dev_local_only_secret", HttpStatusCode.BadRequest)]
    public async Task Validates_key_and_period(string? key, HttpStatusCode expected)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "/v1/journey?hours=721");
        if (key is not null)
        {
            request.Headers.Add("X-Tarantula-Read-Key", key);
        }

        using var response = await factory.CreateClient().SendAsync(request);
        Assert.Equal(expected, response.StatusCode);
    }

    [Fact]
    public async Task Groups_navigation_and_errors_and_keeps_recent_sessions_out_of_exits()
    {
        var now = DateTimeOffset.UtcNow;
        factory.Journey.Events =
        [
            Event("a", "$pageview", "/", -60),
            Event("a", "$pageview", "/products/12?private=value", -59),
            Event("a", "$pageview", "/products/12?private=value", -58),
            Event("a", "$click", "/products/12", -58),
            Event("a", "$click", "/products/12", -57),
            Event("a", "checkout_failed", "/products/12", -57),
            Event("a", "checkout_failed", "/products/12", -56),
            Event("a", "$pageview", "/cart", -55),
            Event("b", "$pageview", "/", -50),
            Event("b", "$pageview", "/products/99", -49),
            Event("b", "$heartbeat", "/products/99", -5),
            Event("c", "$pageview", "/", -63),
            Event("d", "$pageview", "/out-of-range", -2_000),
        ];
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Tarantula-Read-Key", "rk_dev_local_only_secret");
        using var response = await client.GetAsync("/v1/journey?hours=24");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.True(response.Headers.CacheControl?.NoStore);

        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(3, body.GetProperty("sessions").GetInt32());
        Assert.Equal(1, body.GetProperty("errorSessions").GetInt32());
        var entry = body.GetProperty("entries")[0];
        Assert.Equal(1, entry.GetProperty("exited").GetInt32());
        Assert.Equal(2, entry.GetProperty("continued").GetInt32());
        var product = Assert.Single(entry.GetProperty("next").EnumerateArray());
        Assert.Equal("/products/:id", product.GetProperty("page").GetString());
        Assert.Equal(1, product.GetProperty("pending").GetInt32());
        Assert.Equal(1, product.GetProperty("errorSessions").GetInt32());
        Assert.Equal(1, product.GetProperty("errors")[0].GetProperty("sessions").GetInt32());
        var interaction = Assert.Single(product.GetProperty("interactions").EnumerateArray());
        Assert.Equal("$click", interaction.GetProperty("name").GetString());
        Assert.Equal(1, interaction.GetProperty("sessions").GetInt32());
        Assert.Equal("/cart", product.GetProperty("next")[0].GetProperty("page").GetString());
        Assert.DoesNotContain("private", body.GetRawText(), StringComparison.Ordinal);

        var fromProduct = await client.GetFromJsonAsync<JsonElement>("/v1/journey?hours=24&start=%2Fproducts%2F%3Aid");
        Assert.Equal(2, fromProduct.GetProperty("sessions").GetInt32());
        Assert.Equal("/products/:id", fromProduct.GetProperty("startPage").GetString());
        Assert.Equal("/products/:id", fromProduct.GetProperty("entries")[0].GetProperty("page").GetString());

        JourneyEvent Event(string session, string name, string path, int minutes) =>
            new(session, "visitor", name, "https://shop.example" + path, now.AddMinutes(minutes));
    }
}
