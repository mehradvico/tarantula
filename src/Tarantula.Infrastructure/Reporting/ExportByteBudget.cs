namespace Tarantula.Infrastructure.Reporting;

internal sealed class ExportLimitException : Exception { }
internal sealed class ExportSourceException : Exception { }

internal sealed class ExportByteBudget(int limit)
{
    private int used;
    public void Reserve(int count)
    {
        if (count < 0 || count > limit - used) throw new ExportLimitException();
        used += count;
    }
}

// Counts bytes before writing. Does not own the underlying stream, which its caller disposes.
internal sealed class ExportBudgetStream(Stream inner, ExportByteBudget budget) : Stream
{
    public override bool CanRead => false;
    public override bool CanSeek => false;
    public override bool CanWrite => true;
    public override long Length => throw new NotSupportedException();
    public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
    public override void Flush() => inner.Flush();
    public override void Write(byte[] buffer, int offset, int count)
    { budget.Reserve(count); inner.Write(buffer, offset, count); }
    public override void Write(ReadOnlySpan<byte> buffer)
    { budget.Reserve(buffer.Length); inner.Write(buffer); }
    public override int Read(byte[] buffer, int offset, int count) => throw new NotSupportedException();
    public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
    public override void SetLength(long value) => throw new NotSupportedException();
}
