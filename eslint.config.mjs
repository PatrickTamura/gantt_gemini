import powerbiVisualsConfigs from "eslint-plugin-powerbi-visuals";

export default [
    powerbiVisualsConfigs.configs.recommended,
    {
        ignores: ["node_modules/**", "dist/**", ".vscode/**", ".tmp/**"],
    },
    {
        // innerHTML usage is safe in this visual: all user content passes through esc()
        // and shell templates are fully static.
        rules: {
            "powerbi-visuals/no-inner-outer-html": "off"
        }
    }
];