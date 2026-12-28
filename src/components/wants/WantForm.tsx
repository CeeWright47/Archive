import { Ionicons } from "@expo/vector-icons";
import { type ReactNode } from "react";
import {
    Alert,
    Linking,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
    type TextInputProps,
} from "react-native";

import { FilterChip } from "@/components/wardrobe/CategoryChips";
import { errorMessage } from "@/lib/errorMessage";
import { PIECE_CATEGORIES } from "@/storage/pieces";
import { wantLinkUrl, type WantDetails } from "@/storage/wants";
import { theme } from "@/theme/tokens";

interface WantFormProps {
  value: WantDetails;
  onChange: (value: WantDetails) => void;
}

/** The editable details of a "buy later" item. */
export function WantForm({ value, onChange }: WantFormProps) {
  const url = wantLinkUrl(value.link);

  async function openLink() {
    if (!url) return;
    try {
      await Linking.openURL(url);
    } catch (error) {
      Alert.alert("Couldn’t open link", errorMessage(error));
    }
  }

  return (
    <View style={styles.fields}>
      <Field label="Name">
        <Input
          accessibilityLabel="Name"
          value={value.item}
          onChangeText={(item) => onChange({ ...value, item })}
          placeholder="What is it?"
        />
      </Field>
      <Field label="Category">
        <View style={styles.chips}>
          {PIECE_CATEGORIES.map((category) => (
            <FilterChip
              key={category}
              label={category}
              active={value.category === category}
              // Tapping the selected one clears it.
              onPress={() =>
                onChange({
                  ...value,
                  category: value.category === category ? null : category,
                })
              }
            />
          ))}
        </View>
      </Field>
      <Field label="Where it’s from">
        <Input
          accessibilityLabel="Where it’s from"
          value={value.store}
          onChangeText={(store) => onChange({ ...value, store })}
          placeholder="Store or brand"
          autoCapitalize="words"
          autoCorrect={false}
        />
      </Field>
      <Field label="Price">
        <Input
          accessibilityLabel="Price"
          value={value.price}
          onChangeText={(price) => onChange({ ...value, price })}
          placeholder="Not set"
        />
      </Field>
      <Field label="Link">
        <Input
          accessibilityLabel="Link"
          value={value.link}
          onChangeText={(link) => onChange({ ...value, link })}
          placeholder="Paste a link"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        {url ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Open link"
            onPress={openLink}
            style={styles.linkButton}
          >
            <Ionicons
              name="open-outline"
              size={theme.spacing.md}
              color={theme.colors.accent}
            />
            <Text style={styles.linkLabel}>Open link</Text>
          </Pressable>
        ) : null}
      </Field>
    </View>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

function Input(props: TextInputProps) {
  return (
    <TextInput
      style={styles.input}
      placeholderTextColor={theme.colors.textMuted}
      {...props}
    />
  );
}

/** The accent and outline buttons used across the "buy later" screens. */
export function WantButton({
  label,
  onPress,
  primary,
  destructive,
  disabled,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  destructive?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary && styles.buttonPrimary,
        (pressed || disabled) && styles.buttonDimmed,
      ]}
    >
      <Text
        style={[
          styles.buttonLabel,
          primary && styles.buttonLabelPrimary,
          destructive && styles.buttonLabelDestructive,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fields: {
    gap: theme.spacing.sm,
  },
  field: {
    gap: theme.spacing.xxs,
  },
  fieldLabel: {
    fontSize: theme.typography.caption1.fontSize,
    lineHeight: theme.typography.caption1.lineHeight,
    color: theme.colors.textMuted,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  },
  // No lineHeight: iOS pushes a single-line input's text off centre with one.
  input: {
    minHeight: 44,
    fontSize: theme.typography.body.fontSize,
    color: theme.colors.text,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    backgroundColor: theme.colors.background,
  },
  linkButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: theme.spacing.xxs,
    paddingVertical: theme.spacing.xs,
  },
  linkLabel: {
    fontSize: theme.typography.subheadline.fontSize,
    lineHeight: theme.typography.subheadline.lineHeight,
    color: theme.colors.accent,
  },
  button: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
  buttonPrimary: {
    backgroundColor: theme.colors.accent,
    borderColor: theme.colors.accent,
  },
  buttonDimmed: {
    opacity: 0.6,
  },
  buttonLabel: {
    fontSize: theme.typography.headline.fontSize,
    lineHeight: theme.typography.headline.lineHeight,
    fontWeight: theme.typography.headline.fontWeight,
    color: theme.colors.text,
  },
  buttonLabelPrimary: {
    color: theme.colors.background,
  },
  buttonLabelDestructive: {
    color: theme.colors.danger,
  },
});
