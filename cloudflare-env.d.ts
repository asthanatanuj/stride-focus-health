declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    INTEGRATION_ENCRYPTION_KEY?: string;
    ASSETS?: Fetcher;
    ENABLE_LIVE_RESTAURANTS?: string;
  }
}
