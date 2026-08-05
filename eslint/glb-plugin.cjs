'use strict'

// Local ESLint plugin for GLB Viewer project rules.
//
// no-literal-color: fails the build when a literal hex color appears in a
// string/template literal anywhere under src/ui/, so every color must come
// from the tokens in src/styles/tokens.css (plan §5 "Frontend conventions").

const HEX_COLOR = /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![\w])/

const noLiteralColor = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Forbid literal hex colors under src/ui/; use design tokens.',
    },
    messages: {
      literalColor:
        'Literal color "{{ value }}" is not allowed under src/ui/. Use a token from src/styles/tokens.css instead.',
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename()
    const isUi = /src\/ui\//.test(filename)

    function check(node, value) {
      if (!isUi || typeof value !== 'string') return
      const match = value.match(HEX_COLOR)
      if (match) {
        context.report({
          node,
          messageId: 'literalColor',
          data: { value: match[0] },
        })
      }
    }

    return {
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value)
      },
      TemplateElement(node) {
        check(node, node.value.raw)
      },
    }
  },
}

module.exports = {
  rules: {
    'no-literal-color': noLiteralColor,
  },
}
