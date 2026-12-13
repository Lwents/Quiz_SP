import React from "react";

const URL_PATTERN = /(https?:\/\/[^\s<>"]+)/g;
/** Punctuation that ends the sentence around an address rather than the address itself. */
const TRAILING = /[.,;:!?)\]}\x27]+$/;

export const firstLink = (text: string) => text.match(URL_PATTERN)?.[0].replace(TRAILING, "");

/** Plain text in which web addresses open in a new tab. */
export const LinkedText: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split(URL_PATTERN).map((part, index) => {
      if (index % 2 === 0) return part;
      const url = part.replace(TRAILING, "");
      return (
        <React.Fragment key={index}>
          <a href={url} target="_blank" rel="noopener noreferrer"
            className="break-all font-medium text-blue-600 underline underline-offset-2 hover:text-blue-800">
            {url}
          </a>
          {part.slice(url.length)}
        </React.Fragment>
      );
    })}
  </>
);
