import { test, expect } from "@playwright/test";

test.describe("Web Speech API Voice Input (Phase C E2E)", () => {
  test("successful voice dictation fills text input and displays honest privacy notice", async ({
    page,
  }) => {
    // Inject mock SpeechRecognition that fires a result
    await page.addInitScript(() => {
      class MockSpeechRecognition {
        continuous = false;
        interimResults = true;
        lang = "en-IN";
        onresult: ((e: unknown) => void) | null = null;
        onerror: ((e: unknown) => void) | null = null;
        onend: (() => void) | null = null;

        start() {
          setTimeout(() => {
            if (this.onresult) {
              this.onresult({
                results: [
                  {
                    0: { transcript: "Retail store with 3 employees" },
                    isFinal: true,
                    length: 1,
                  },
                ],
              });
            }
            if (this.onend) this.onend();
          }, 100);
        }

        stop() {
          if (this.onend) this.onend();
        }
      }

      // @ts-expect-error Mocking browser speech recognition
      window.SpeechRecognition = MockSpeechRecognition;
      // @ts-expect-error Mocking browser speech recognition
      window.webkitSpeechRecognition = MockSpeechRecognition;
    });

    await page.goto("/journey");

    // Advance past Step 1 (GSTIN) by clicking skip then continue
    const skipBtn = page.getByRole("button", { name: /I don't have a GSTIN|जीएसटी नंबर नहीं है/i });
    await skipBtn.click();
    const continueBtn = page.getByRole("button", { name: /Continue to Advisor|सलाहकार के पास जाएं/i });
    await continueBtn.click();

    // Now on Step 2 (Sathi Advises). The one-box advisor is the fallback under Ask Sathi.
    await page.getByTestId("basic-advisor").locator("summary").click();
    // Find the mic button
    const micBtn = page.getByRole("button", { name: /Speak requirements|Speak your requirements/i });
    await expect(micBtn).toBeVisible();

    // Click microphone to begin voice input
    await micBtn.click();

    // Verify transcript was entered into the input
    const input = page.locator("#freetext-input");
    await expect(input).toHaveValue(/Retail store with 3 employees/i, { timeout: 5000 });

    // Verify honest privacy notice is shown
    const notice = page.locator("text=Voice typing uses your browser's speech service");
    await expect(notice).toBeVisible();
  });

  test("microphone permission denied displays error message", async ({ page }) => {
    // Inject mock SpeechRecognition that errors with not-allowed
    await page.addInitScript(() => {
      class FailingSpeechRecognition {
        continuous = false;
        interimResults = true;
        lang = "en-IN";
        onresult = null;
        onerror: ((e: { error: string }) => void) | null = null;
        onend: (() => void) | null = null;

        start() {
          setTimeout(() => {
            if (this.onerror) {
              this.onerror({ error: "not-allowed" });
            }
            if (this.onend) this.onend();
          }, 50);
        }

        stop() {
          if (this.onend) this.onend();
        }
      }

      // @ts-expect-error Mocking browser speech recognition
      window.SpeechRecognition = FailingSpeechRecognition;
      // @ts-expect-error Mocking browser speech recognition
      window.webkitSpeechRecognition = FailingSpeechRecognition;
    });

    await page.goto("/journey");
    const skipBtn = page.getByRole("button", { name: /I don't have a GSTIN|जीएसटी नंबर नहीं है/i });
    await skipBtn.click();
    const continueBtn = page.getByRole("button", { name: /Continue to Advisor|सलाहकार के पास जाएं/i });
    await continueBtn.click();
    await page.getByTestId("basic-advisor").locator("summary").click();

    const micBtn = page.getByRole("button", { name: /Speak requirements|Speak your requirements/i });
    await expect(micBtn).toBeVisible();
    await micBtn.click();

    // Verify error message with role="alert"
    const alert = page.locator('p[role="alert"]');
    await expect(alert).toBeVisible({ timeout: 5000 });
    await expect(alert).toContainText(/Microphone access denied|माइक्रोफ़ोन की अनुमति/i);
  });

  test("unsupported browser disables mic button with informative tooltip", async ({ page }) => {
    // Remove SpeechRecognition to simulate unsupported browser (like Firefox)
    await page.addInitScript(() => {
      // @ts-expect-error Deleting browser speech recognition
      delete window.SpeechRecognition;
      // @ts-expect-error Deleting browser speech recognition
      delete window.webkitSpeechRecognition;
    });

    await page.goto("/journey");
    const skipBtn = page.getByRole("button", { name: /I don't have a GSTIN|जीएसटी नंबर नहीं है/i });
    await skipBtn.click();
    const continueBtn = page.getByRole("button", { name: /Continue to Advisor|सलाहकार के पास जाएं/i });
    await continueBtn.click();
    await page.getByTestId("basic-advisor").locator("summary").click();

    // The mic button should be disabled with tooltip
    const disabledMicBtn = page.locator('button[title*="Voice typing works in Chrome, Edge or Safari"]');
    await expect(disabledMicBtn).toBeVisible();
    await expect(disabledMicBtn).toBeDisabled();
  });
});
