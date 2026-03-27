export interface IStorageProvider {
  save(id: string, data: Buffer, mimeType: string): Promise<string>;
  getStream(id: string): Promise<ReadableStream<Uint8Array>>;
  delete(id: string): Promise<void>;
  getUrl(id: string): string;
  exists(id: string): Promise<boolean>;
}
