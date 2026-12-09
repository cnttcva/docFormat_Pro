type ApplyDictionary = (
  text: string
) => string;

interface ProtectedPersonName {
  token: string;
  originalText: string;
  restoredText: string;
}

interface PersonNameRange {
  start: number;
  end: number;
  originalText: string;
}

/**
 * Danh sách họ Việt Nam thường gặp.
 *
 * Danh sách này chỉ dùng làm điều kiện xác nhận
 * từ đầu tiên của cụm có khả năng là họ và tên.
 */
const COMMON_VIETNAMESE_SURNAMES =
  new Set<string>([
    'nguyễn',
    'trần',
    'lê',
    'phạm',
    'hoàng',
    'huỳnh',
    'phan',
    'vũ',
    'võ',
    'đặng',
    'bùi',
    'đỗ',
    'hồ',
    'ngô',
    'dương',
    'lý',
    'đinh',
    'đàm',
    'đoàn',
    'trịnh',
    'trương',
    'cao',
    'lương',
    'lưu',
    'mai',
    'tạ',
    'thái',
    'tô',
    'tôn',
    'tống',
    'châu',
    'chu',
    'kiều',
    'la',
    'lâm',
    'mạc',
    'ninh',
    'quách',
    'thạch',
    'thân',
    'vi',
    'Êban',
    'Niê Siêng',
    'Niê Kdăm',
    'Buôn Yă',
    'Kdoh',
    'Điểu',
    'Kbuôr',
    'Đinh',
    'hà'
  ]);

/**
 * Các từ cho biết cụm họ tên đã kết thúc.
 *
 * Chỉ dùng sau khi đã nhận diện được tối thiểu
 * hai thành phần của họ và tên.
 */
const PERSON_NAME_STOP_WORDS =
  new Set<string>([
    'và',
    'cùng',
    'giữ',
    'làm',
    'được',
    'đã',
    'sẽ',
    'đang',
    'theo',
    'tại',
    'thuộc',
    'về',
    'vào',
    'từ',
    'đến',
    'với',
    'là',
    'để',
    'do',
    'trong',
    'ngoài',
    'sau',
    'trước',
    'có',
    'không',
    'chịu',
    'trách',
    'chức',
    'vụ',
    'giáo',
    'hiệu',
    'trưởng',
    'phó',
    'nhận',
    'thi',
    'hành'
  ]);

/**
 * Các ngữ cảnh có thể đứng trước họ và tên.
 *
 * Cụm dài được đặt trước cụm ngắn để tránh
 * “đối với bà” chỉ bị nhận thành “đối với”.
 */
const PERSON_CONTEXT_PATTERN =
  /(?:^|[^\p{L}\p{N}])(?:đối\s+với\s+đồng\s+chí|đối\s+với\s+ông|đối\s+với\s+bà|của\s+đồng\s+chí|của\s+ông|của\s+bà|đồng\s+chí|ông|bà|bổ\s+nhiệm|khen\s+thưởng|đối\s+với|điều\s+động|miễn\s+nhiệm|công\s+nhận|phân\s+công)\s+/giu;

const normalizeForCompare = (
  value: string
): string => {
  return String(value || '')
    .normalize('NFC')
    .toLocaleLowerCase('vi-VN')
    .trim();
};

const isVietnameseSurname = (
  value: string
): boolean => {
  return COMMON_VIETNAMESE_SURNAMES.has(
    normalizeForCompare(value)
  );
};

const isAllLowercaseName = (
  value: string
): boolean => {
  const letters = String(value || '')
    .replace(
      /[^\p{L}Đđ]/gu,
      ''
    );

  if (!letters) {
    return false;
  }

  return (
    letters ===
    letters.toLocaleLowerCase(
      'vi-VN'
    )
  );
};

const uppercaseFirstVietnameseLetter = (
  value: string
): string => {
  if (!value) {
    return value;
  }

  return (
    value
      .charAt(0)
      .toLocaleUpperCase('vi-VN') +
    value.slice(1)
  );
};

const toVietnamesePersonNameCase = (
  value: string
): string => {
  return String(value || '')
    .split(/(\s+)/)
    .map(part => {
      if (/^\s+$/.test(part)) {
        return part;
      }

      return part
        .split(/([-’'])/)
        .map(piece => {
          if (
            piece === '-' ||
            piece === '’' ||
            piece === "'"
          ) {
            return piece;
          }

          const lowerPiece =
            piece.toLocaleLowerCase(
              'vi-VN'
            );

          return uppercaseFirstVietnameseLetter(
            lowerPiece
          );
        })
        .join('');
    })
    .join('');
};

/**
 * Tìm cụm họ tên ngay sau một ngữ cảnh đã xác định.
 *
 * Điều kiện:
 * - từ đầu tiên phải là một họ Việt Nam phổ biến;
 * - họ tên có từ 2 đến 5 thành phần;
 * - chỉ gồm chữ cái tiếng Việt;
 * - dừng khi gặp dấu câu hoặc từ nghiệp vụ.
 */
const findPersonNameAfterContext = (
  text: string,
  contextEnd: number
): PersonNameRange | null => {
  const tail = text.slice(
    contextEnd
  );

  const wordPattern =
    /[\p{L}Đđ]+(?:[-’'][\p{L}Đđ]+)*/gu;

  const words: Array<{
    text: string;
    start: number;
    end: number;
  }> = [];

  let previousEnd = 0;
  let match:
    RegExpExecArray | null;

  while (
    words.length < 5 &&
    (
      match =
        wordPattern.exec(tail)
    )
  ) {
    const between =
      tail.slice(
        previousEnd,
        match.index
      );

    if (
      words.length === 0
        ? !/^\s*$/.test(between)
        : !/^\s+$/.test(between)
    ) {
      break;
    }

    const word = match[0];
    const normalizedWord =
      normalizeForCompare(word);

    if (
      words.length === 0 &&
      !isVietnameseSurname(word)
    ) {
      return null;
    }

    if (
      words.length >= 2 &&
      PERSON_NAME_STOP_WORDS.has(
        normalizedWord
      )
    ) {
      break;
    }

    words.push({
      text: word,
      start:
        contextEnd +
        match.index,
      end:
        contextEnd +
        match.index +
        word.length
    });

    previousEnd =
      match.index +
      word.length;
  }

  if (words.length < 2) {
    return null;
  }

  const firstWord = words[0];
  const lastWord =
    words[words.length - 1];

  return {
    start: firstWord.start,
    end: lastWord.end,
    originalText:
      text.slice(
        firstWord.start,
        lastWord.end
      )
  };
};

const detectPersonNameRanges = (
  text: string
): PersonNameRange[] => {
  const ranges:
    PersonNameRange[] = [];

  const contextPattern =
    new RegExp(
      PERSON_CONTEXT_PATTERN.source,
      PERSON_CONTEXT_PATTERN.flags
    );

  let contextMatch:
    RegExpExecArray | null;

  while (
    (
      contextMatch =
        contextPattern.exec(text)
    )
  ) {
    const range =
      findPersonNameAfterContext(
        text,
        contextPattern.lastIndex
      );

    if (!range) {
      continue;
    }

    const overlapsExisting =
      ranges.some(existing =>
        range.start <
          existing.end &&
        range.end >
          existing.start
      );

    if (!overlapsExisting) {
      ranges.push(range);
    }
  }

  return ranges;
};

/**
 * Bảo vệ họ tên người trong trích yếu Quyết định Chi bộ.
 *
 * Nguyên tắc:
 * 1. Tên đã được người dùng viết đúng hoa/thường:
 *    giữ nguyên tuyệt đối.
 * 2. Tên viết hoàn toàn bằng chữ thường:
 *    phục hồi kiểu Nguyễn Thị Thùy.
 * 3. Không sửa dấu tiếng Việt của tên.
 * 4. Không nhận diện khi từ đầu tiên không phải họ
 *    Việt Nam phổ biến.
 * 5. Tên được thay bằng token trước khi chạy từ điển,
 *    sau đó khôi phục lại.
 */
export const protectQuyetDinhChiBoSummaryPersonNames = (
  text: string,
  applyDictionary: ApplyDictionary
): string => {
  const sourceText =
    String(text || '')
      .normalize('NFC');

  if (!sourceText.trim()) {
    return sourceText.trim();
  }

  const ranges =
    detectPersonNameRanges(
      sourceText
    );

  if (ranges.length === 0) {
    return applyDictionary(
      sourceText
    );
  }

  const protectedNames:
    ProtectedPersonName[] = [];

  let protectedText =
    sourceText;

  const rangesDescending =
    [...ranges].sort(
      (a, b) =>
        b.start - a.start
    );

  rangesDescending.forEach(
    (range, index) => {
      const token =
        `DPARTYPERSON${index}TOKEN`;

      const originalText =
        range.originalText;

      const restoredText =
        isAllLowercaseName(
          originalText
        )
          ? toVietnamesePersonNameCase(
              originalText
            )
          : originalText;

      protectedNames.push({
        token,
        originalText,
        restoredText
      });

      protectedText =
        protectedText.slice(
          0,
          range.start
        ) +
        token +
        protectedText.slice(
          range.end
        );
    }
  );

  let result =
    applyDictionary(
      protectedText
    );

  protectedNames.forEach(
    protectedName => {
      result = result.replace(
        new RegExp(
          protectedName.token,
          'gi'
        ),
        protectedName.restoredText
      );
    }
  );

  return result;
};