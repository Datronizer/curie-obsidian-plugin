export async function hashString(text: string): Promise<string>
{
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    return hashBuffer(data);
}

export async function hashBuffer(buffer: ArrayBuffer | Uint8Array): Promise<string>
{
    const digest = await crypto.subtle.digest("SHA-256", buffer as BufferSource);
    const uint8Array = new Uint8Array(digest);
    let hashHex = "";
    for (let i = 0; i < uint8Array.length; i++)
    {
        const byte = uint8Array[i];
        hashHex += (byte < 16 ? "0" : "") + byte.toString(16);
    }
    return hashHex;
}

export async function hashData(data: string | ArrayBuffer | Uint8Array): Promise<string>
{
    if (typeof data === "string")
    {
        return hashString(data);
    }
    return hashBuffer(data);
}

