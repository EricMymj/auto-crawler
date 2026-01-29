/**
 * Content Template Engine
 * Manages content templates and transformations for different platforms
 */

import { Content, TransformedContent } from '../types/platform.types';

export interface ContentTemplate {
  id: string;
  name: string;
  description?: string;
  platforms: string[];
  fields: TemplateField[];
  transformations: ContentTransformation[];
  variables?: TemplateVariable[];
  examples?: TemplateExample[];
}

export interface TemplateField {
  source: string; // Source field from content
  target: string; // Target field for platform
  transform?: FieldTransform;
  maxLength?: number;
  required?: boolean;
  default?: any;
}

export interface FieldTransform {
  type: 'truncate' | 'markdown' | 'html' | 'plaintext' | 'uppercase' | 'lowercase' | 'title' | 'custom';
  options?: Record<string, any>;
  customFunction?: (value: any) => any;
}

export interface ContentTransformation {
  name: string;
  type: 'replace' | 'append' | 'prepend' | 'format' | 'extract';
  field: string;
  pattern?: string | RegExp;
  replacement?: string;
  template?: string;
}

export interface TemplateVariable {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date';
  required?: boolean;
  default?: any;
  description?: string;
}

export interface TemplateExample {
  input: Partial<Content>;
  output: Partial<Content>;
  description?: string;
}

export class ContentTemplateEngine {
  private templates: Map<string, ContentTemplate> = new Map();
  private customTransforms: Map<string, (value: any) => any> = new Map();

  constructor() {
    this.initializeDefaultTemplates();
  }

  /**
   * Initialize default templates
   */
  private initializeDefaultTemplates(): void {
    // Product launch template
    this.addTemplate({
      id: 'product-launch',
      name: 'Product Launch Template',
      description: 'Template for launching products on Product Hunt and Hot100.ai',
      platforms: ['producthunt', 'hot100ai'],
      fields: [
        {
          source: 'title',
          target: 'name',
          transform: {
            type: 'truncate',
            options: { maxLength: 60 }
          },
          required: true
        },
        {
          source: 'description',
          target: 'tagline',
          transform: {
            type: 'truncate',
            options: { maxLength: 60 }
          },
          required: true
        },
        {
          source: 'description',
          target: 'description',
          transform: {
            type: 'markdown',
            options: { convertLinks: true }
          },
          maxLength: 500
        }
      ],
      transformations: [
        {
          name: 'add-launch-tag',
          type: 'append',
          field: 'tags',
          replacement: 'launch'
        }
      ]
    });

    // Social media announcement template
    this.addTemplate({
      id: 'social-announcement',
      name: 'Social Media Announcement',
      description: 'Template for social media posts',
      platforms: ['twitter', 'facebook', 'linkedin'],
      fields: [
        {
          source: 'title',
          target: 'title',
          transform: {
            type: 'truncate',
            options: { maxLength: 100 }
          }
        },
        {
          source: 'description',
          target: 'content',
          transform: {
            type: 'plaintext'
          }
        }
      ],
      transformations: [
        {
          name: 'twitter-format',
          type: 'format',
          field: 'content',
          template: '🚀 {{title}}\n\n{{description}}\n\n{{url}}\n\n{{hashtags}}'
        }
      ],
      variables: [
        {
          name: 'hashtags',
          type: 'string',
          default: '#launch #startup #tech',
          description: 'Hashtags to include in social posts'
        }
      ]
    });

    // LinkedIn article template
    this.addTemplate({
      id: 'linkedin-article',
      name: 'LinkedIn Article',
      description: 'Template for LinkedIn long-form articles',
      platforms: ['linkedin'],
      fields: [
        {
          source: 'title',
          target: 'headline',
          transform: {
            type: 'title'
          },
          maxLength: 150
        },
        {
          source: 'description',
          target: 'body',
          transform: {
            type: 'html',
            options: {
              allowedTags: ['p', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'h2', 'h3']
            }
          }
        }
      ],
      transformations: [
        {
          name: 'professional-tone',
          type: 'replace',
          field: 'body',
          pattern: '\\b(awesome|cool|amazing)\\b',
          replacement: 'excellent'
        }
      ]
    });
  }

  /**
   * Add a template
   */
  addTemplate(template: ContentTemplate): void {
    this.templates.set(template.id, template);
    console.log(`📄 Added template: ${template.name}`);
  }

  /**
   * Get template by ID
   */
  getTemplate(templateId: string): ContentTemplate | undefined {
    return this.templates.get(templateId);
  }

  /**
   * Get all templates
   */
  getAllTemplates(): ContentTemplate[] {
    return Array.from(this.templates.values());
  }

  /**
   * Get templates for platform
   */
  getTemplatesForPlatform(platformId: string): ContentTemplate[] {
    return this.getAllTemplates().filter(t => t.platforms.includes(platformId));
  }

  /**
   * Register custom transform function
   */
  registerCustomTransform(name: string, fn: (value: any) => any): void {
    this.customTransforms.set(name, fn);
  }

  /**
   * Apply template to content
   */
  async applyTemplate(
    content: Content,
    template: ContentTemplate,
    variables?: Record<string, any>
  ): Promise<TransformedContent> {
    const transformed: any = {
      ...content,
      platformId: template.platforms[0],
      transformedAt: new Date(),
      transformations: []
    };

    // Apply field mappings
    for (const field of template.fields) {
      let value = this.getNestedValue(content, field.source);

      // Apply default if value is missing
      if (value === undefined || value === null) {
        if (field.default !== undefined) {
          value = field.default;
        } else if (field.required) {
          throw new Error(`Required field ${field.source} is missing`);
        } else {
          continue;
        }
      }

      // Apply transform
      if (field.transform) {
        value = this.applyFieldTransform(value, field.transform);
      }

      // Apply max length
      if (field.maxLength && typeof value === 'string' && value.length > field.maxLength) {
        value = value.substring(0, field.maxLength - 3) + '...';
      }

      // Set transformed value
      this.setNestedValue(transformed, field.target, value);
    }

    // Apply content transformations
    for (const transformation of template.transformations) {
      transformed.transformations.push(transformation.name);

      switch (transformation.type) {
        case 'replace':
          transformed[transformation.field] = this.applyReplace(
            transformed[transformation.field],
            transformation.pattern!,
            transformation.replacement!
          );
          break;

        case 'append':
          transformed[transformation.field] = this.applyAppend(
            transformed[transformation.field],
            transformation.replacement!
          );
          break;

        case 'prepend':
          transformed[transformation.field] = this.applyPrepend(
            transformed[transformation.field],
            transformation.replacement!
          );
          break;

        case 'format':
          transformed[transformation.field] = this.applyFormat(
            transformation.template!,
            { ...transformed, ...variables }
          );
          break;

        case 'extract':
          transformed[transformation.field] = this.applyExtract(
            transformed[transformation.field],
            transformation.pattern!
          );
          break;
      }
    }

    return transformed as TransformedContent;
  }

  /**
   * Apply field transform
   */
  private applyFieldTransform(value: any, transform: FieldTransform): any {
    switch (transform.type) {
      case 'truncate':
        if (typeof value === 'string' && transform.options?.maxLength) {
          return value.length > transform.options.maxLength
            ? value.substring(0, transform.options.maxLength - 3) + '...'
            : value;
        }
        return value;

      case 'markdown':
        return this.convertMarkdown(value, transform.options);

      case 'html':
        return this.convertHtml(value, transform.options);

      case 'plaintext':
        return this.convertPlaintext(value);

      case 'uppercase':
        return typeof value === 'string' ? value.toUpperCase() : value;

      case 'lowercase':
        return typeof value === 'string' ? value.toLowerCase() : value;

      case 'title':
        return typeof value === 'string'
          ? value.replace(/\w\S*/g, txt =>
              txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
            )
          : value;

      case 'custom':
        if (transform.customFunction) {
          return transform.customFunction(value);
        }
        // Check registered custom transforms
        const customFn = this.customTransforms.get(transform.options?.name);
        if (customFn) {
          return customFn(value);
        }
        return value;

      default:
        return value;
    }
  }

  /**
   * Apply replace transformation
   */
  private applyReplace(value: string, pattern: string | RegExp, replacement: string): string {
    if (typeof value !== 'string') return value;

    const regex = typeof pattern === 'string' ? new RegExp(pattern, 'gi') : pattern;
    return value.replace(regex, replacement);
  }

  /**
   * Apply append transformation
   */
  private applyAppend(value: any, append: string): any {
    if (Array.isArray(value)) {
      return [...value, append];
    }
    if (typeof value === 'string') {
      return value + append;
    }
    return value;
  }

  /**
   * Apply prepend transformation
   */
  private applyPrepend(value: any, prepend: string): any {
    if (Array.isArray(value)) {
      return [prepend, ...value];
    }
    if (typeof value === 'string') {
      return prepend + value;
    }
    return value;
  }

  /**
   * Apply format transformation
   */
  private applyFormat(template: string, data: Record<string, any>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return data[key] !== undefined ? String(data[key]) : match;
    });
  }

  /**
   * Apply extract transformation
   */
  private applyExtract(value: string, pattern: string | RegExp): string {
    if (typeof value !== 'string') return value;

    const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
    const match = value.match(regex);

    return match ? match[1] || match[0] : '';
  }

  /**
   * Convert markdown to HTML
   */
  private convertMarkdown(value: string, options?: Record<string, any>): string {
    if (typeof value !== 'string') return value;

    // Simple markdown to HTML conversion
    let html = value;

    // Convert headers
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    // Convert bold
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    // Convert italic
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

    // Convert links
    if (options?.convertLinks !== false) {
      html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
    }

    // Convert line breaks
    html = html.replace(/\n/g, '<br>');

    return html;
  }

  /**
   * Convert to HTML with allowed tags
   */
  private convertHtml(value: string, options?: Record<string, any>): string {
    if (typeof value !== 'string') return value;

    // If already HTML, sanitize based on allowed tags
    if (options?.allowedTags) {
      // Simple tag filtering (in production, use a proper HTML sanitizer)
      const allowedTags = options.allowedTags as string[];
      const tagRegex = /<\/?([a-z]+)[^>]*>/gi;

      return value.replace(tagRegex, (match, tag) => {
        return allowedTags.includes(tag.toLowerCase()) ? match : '';
      });
    }

    return value;
  }

  /**
   * Convert to plain text
   */
  private convertPlaintext(value: string): string {
    if (typeof value !== 'string') return value;

    // Remove HTML tags
    let text = value.replace(/<[^>]*>/g, '');

    // Convert HTML entities
    text = text.replace(/&nbsp;/g, ' ');
    text = text.replace(/&amp;/g, '&');
    text = text.replace(/&lt;/g, '<');
    text = text.replace(/&gt;/g, '>');
    text = text.replace(/&quot;/g, '"');
    text = text.replace(/&#39;/g, "'");

    // Remove extra whitespace
    text = text.replace(/\s+/g, ' ').trim();

    return text;
  }

  /**
   * Get nested value from object
   */
  private getNestedValue(obj: any, path: string): any {
    const keys = path.split('.');
    let value = obj;

    for (const key of keys) {
      if (value === null || value === undefined) return undefined;
      value = value[key];
    }

    return value;
  }

  /**
   * Set nested value in object
   */
  private setNestedValue(obj: any, path: string, value: any): void {
    const keys = path.split('.');
    const lastKey = keys.pop()!;
    let target = obj;

    for (const key of keys) {
      if (!target[key]) {
        target[key] = {};
      }
      target = target[key];
    }

    target[lastKey] = value;
  }

  /**
   * Validate content against template
   */
  validateContent(content: Content, template: ContentTemplate): {
    valid: boolean;
    errors: string[];
    warnings: string[];
  } {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check required fields
    for (const field of template.fields) {
      if (field.required) {
        const value = this.getNestedValue(content, field.source);
        if (value === undefined || value === null || value === '') {
          errors.push(`Required field "${field.source}" is missing`);
        }
      }
    }

    // Check required variables
    if (template.variables) {
      for (const variable of template.variables) {
        if (variable.required && !variable.default) {
          warnings.push(`Variable "${variable.name}" should be provided`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }
}