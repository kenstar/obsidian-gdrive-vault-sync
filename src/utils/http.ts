import { requestUrl } from "obsidian";
import { HttpRequestOptions, HttpResponse, IHttpClient } from "../types";

/**
 * Obsidian requestUrl adapter that returns status and payload without throwing on non-2xx responses.
 * Skips text/json decoding on successful binary downloads to avoid mobile memory spikes.
 */
export class ObsidianHttpClient implements IHttpClient {
  async request(options: HttpRequestOptions): Promise<HttpResponse> {
    const res = await requestUrl({
      url: options.url,
      method: options.method ?? "GET",
      headers: options.headers,
      body: options.body,
      contentType: options.contentType,
      throw: false,
    });

    if (options.responseType === "binary" && res.status >= 200 && res.status < 300) {
      return {
        status: res.status,
        headers: res.headers,
        text: "",
        json: null,
        arrayBuffer: res.arrayBuffer,
      };
    }

    let text = "";
    try {
      text = res.text;
    } catch {
      text = "";
    }

    let parsedJson: unknown = null;
    try {
      parsedJson = res.json;
    } catch {
      parsedJson = null;
    }

    return {
      status: res.status,
      headers: res.headers,
      text,
      json: parsedJson,
      arrayBuffer: res.arrayBuffer,
    };
  }
}
