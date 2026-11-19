// OpenAfricaMaps · preset Tailwind 3 : presets: [require('./tailwind.preset.js')]
// Source : tokens.json.
module.exports = {
  theme: {
    extend: {
      colors: {
        "surface": "#FBF5F4",
        "on-surface": "#241C19",
        "on-surface-variant": "#786F6C",
        "primary": "#C4502A",
        "on-primary": "#FFFFFF",
        "outline-variant": "#E3D5D1",
      },
      fontFamily: {
        "titre": ["Readex Pro", "sans-serif"],
        "corps": ["Fira Sans", "sans-serif"],
      },
      fontWeight: {
        "titre-600": "600",
        "corps-400": "400",
        "corps-600": "600",
      },
      fontSize: {
        "12": "12px",
        "14": "14px",
        "16": "16px",
        "24": "24px",
        "40": "40px",
        "64": "64px",
      },
      borderRadius: {
        "carte": "10px",
        "petit": "4px",
      },
    },
  },
};
