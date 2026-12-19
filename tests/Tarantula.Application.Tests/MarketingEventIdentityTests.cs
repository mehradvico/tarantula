using Tarantula.Application.Abstractions;
using Tarantula.Application.Ingest;
using Tarantula.Domain.Events;
namespace Tarantula.Application.Tests;
public sealed class MarketingEventIdentityTests
{
    private sealed class Registry(string project) : IProjectRegistry
    {
        public Task<ProjectInfo?> FindByWriteKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(new(project,project,[]));
        public Task<ProjectInfo?> FindByReadKeyAsync(string key,CancellationToken ct)=>Task.FromResult<ProjectInfo?>(null);
    }
    private sealed class Store : IEventStore
    {
        public List<TrackedEvent> Events {get;}=[];
        public Task AppendAsync(IReadOnlyList<TrackedEvent> events,CancellationToken ct){Events.AddRange(events);return Task.CompletedTask;}
    }
    private static IncomingEvent Event(string? id)=>new("view_item",null,"anonymous-1","session-1",null,null,null,null,ConsentLevel.Analytics,"{}",id);
    [Fact]
    public async Task Retry_identity_is_stable_and_project_scoped()
    {
        var a=new Store();var b=new Store();
        var first=new IngestEventsHandler(new Registry("a"),a,TimeProvider.System);
        var other=new IngestEventsHandler(new Registry("b"),b,TimeProvider.System);
        var command=new IngestEventsCommand("key",[Event("e_0123456789abcdef0123456789abcdef")],null,null,null);
        await first.HandleAsync(command,default);await first.HandleAsync(command,default);await other.HandleAsync(command,default);
        Assert.Equal(a.Events[0].Id,a.Events[1].Id);Assert.NotEqual(a.Events[0].Id,b.Events[0].Id);
    }
    [Fact]
    public async Task Duplicate_in_batch_is_not_appended_twice_and_malformed_identity_is_rejected()
    {
        var store=new Store();var handler=new IngestEventsHandler(new Registry("a"),store,TimeProvider.System);
        var result=await handler.HandleAsync(new("key",[Event("e_0123456789abcdef0123456789abcdef"),Event("e_0123456789abcdef0123456789abcdef"),Event("bad id")],null,null,null),default);
        Assert.Single(store.Events);Assert.Single(result.Value!.Rejected);Assert.Equal("invalid_event_id",result.Value.Rejected[0].Reason);
    }
}
