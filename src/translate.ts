import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

export const MODEL = "claude-opus-5-5";

const TranslationSchema = z.object({
  has_text: z.boolean().describe("이미지에 읽을 수 있는 글자가 있으면 true"),
  source_language: z.string().describe("원문 언어 이름 (대상 언어로 표기, 예: 영어, 일본어)"),
  original_text: z.string().describe("이미지에서 읽어낸 원문 그대로 (줄바꿈 유지)"),
  translated_text: z.string().describe("대상 언어로 번역한 글 (줄바꿈/구조 유지)"),
  notes: z.string().describe("관용구·말장난·문화적 맥락 등 짧은 보충 설명. 없으면 빈 문자열"),
});

export type Translation = z.infer<typeof TranslationSchema>;

export type ImageInput = {
  base64: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
};

export class TranslateError extends Error {}

export async function translateImage(
  apiKey: string,
  image: ImageInput,
  targetLanguage: string,
  signal?: AbortSignal,
): Promise<Translation> {
  // 개인용 앱: 사용자의 API 키가 이 기기 브라우저에만 저장되고, 브라우저에서 바로 호출합니다.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

  const system =
    "You are a precise screenshot translator. Read ALL visible text in the image " +
    "(UI labels, chat bubbles, captions, signs, handwriting) in natural reading order, " +
    `then translate it into ${targetLanguage}. Keep line breaks and list/chat structure. ` +
    "Translate naturally, not word-for-word. Do not translate names of apps/brands unless a common " +
    `localized name exists. Write source_language and notes in ${targetLanguage}. ` +
    "If the text is already in the target language, still return it (translated_text = cleaned-up text). " +
    "If there is no readable text, set has_text=false and leave the text fields empty.";

  let response;
  try {
    response = await client.beta.messages.parse(
      {
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        // 번역은 단순 작업이라 빠른 응답을 위해 effort를 low로 둡니다.
        output_config: { effort: "low", format: betaZodOutputFormat(TranslationSchema) },
        system,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: image.mediaType, data: image.base64 },
              },
              { type: "text", text: `Translate the text in this image into ${targetLanguage}.` },
            ],
          },
        ],
      },
      { signal },
    );
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      throw new TranslateError("API 키가 올바르지 않습니다. 설정에서 키를 확인해 주세요.");
    } else if (err instanceof Anthropic.PermissionDeniedError) {
      throw new TranslateError("이 API 키로는 해당 모델을 사용할 권한이 없습니다.");
    } else if (err instanceof Anthropic.RateLimitError) {
      throw new TranslateError("요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.");
    } else if (err instanceof Anthropic.BadRequestError) {
      throw new TranslateError(`요청 오류: ${err.message}`);
    } else if (err instanceof Anthropic.APIConnectionError) {
      throw new TranslateError("네트워크에 연결할 수 없습니다.");
    } else if (err instanceof Anthropic.APIError) {
      throw new TranslateError(`서버 오류 (${err.status ?? "?"}). 다시 시도해 주세요.`);
    }
    throw err;
  }

  if (response.stop_reason === "refusal") {
    throw new TranslateError("이 이미지는 처리할 수 없습니다 (요청이 거절되었습니다).");
  }
  if (response.stop_reason === "max_tokens") {
    throw new TranslateError("글이 너무 길어 번역이 잘렸습니다. 이미지를 나눠서 시도해 주세요.");
  }
  if (!response.parsed_output) {
    throw new TranslateError("번역 결과를 읽지 못했습니다. 다시 시도해 주세요.");
  }
  return response.parsed_output;
}
