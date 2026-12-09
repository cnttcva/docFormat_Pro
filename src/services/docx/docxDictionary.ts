export const createCloudDictionaryApplier = (
  dictionary: any[] = []
): ((text: string) => string) => {
  return (text: string): string => {
    if (
      !text ||
      !dictionary ||
      dictionary.length === 0
    ) {
      return text;
    }

    let newText = text;

    dictionary.forEach(entry => {
      if (entry.wrong && entry.right) {
        const escapedWrong = entry.wrong.replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&"
        );

        const regex = new RegExp(
          escapedWrong,
          "g"
        );

        newText = newText.replace(
          regex,
          entry.right
        );
      }
    });

    return newText;
  };
};