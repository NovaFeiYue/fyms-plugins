# AI model (OpenAI API)

Lets FYMS use a large language model, for example to translate overviews. Anything with the same chat API as OpenAI works: cloud providers, or your own Ollama, vLLM or LM Studio.

## How to use it

1. Enter the API URL, key and model name, save, then select Test connection. The test asks the model one real question and uses a few tokens.
2. Under System → Server settings → AI, set a daily limit and choose which profile each feature uses.
3. On the same page, under Overview translation, turn on the libraries you want translated. From then on only new and updated titles are translated. Select Translate existing for titles that were already there.

- You can add several profiles, for example a cheap model for translation and a better one for other features.
- Your own service is usually on your local network. Turn on Allow local network access under Permissions.
- If you enter prices, FYMS estimates the cost. Your provider’s bill is what counts.

## What is sent

Only the text the current feature needs, such as the overview to translate. Usernames, tokens and file paths are never sent. Titles that look like adult content aren’t sent by default. To include them, select Include adult content for the library on the page above. Most public providers refuse such content and may close your account, so use your own model for it.
