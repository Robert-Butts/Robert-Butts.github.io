# Density Plot
# Question: How much do students sleep on a school night in a normal week and in finals week?
# Put this script and density.csv in the same folder, then in RStudio choose
# Session > Set Working Directory > To Source File Location.

library(tidyverse)

# ---- Gallery look: dark background, soft gray text ----
font <- "IBM Plex Sans"   # use "sans" if IBM Plex Sans is not installed
ink  <- "#8B97A7"

theme_gallery <- function() {
  theme_minimal(base_size = 16, base_family = font) +
    theme(
      plot.background  = element_rect(fill = "#161B23", color = NA),
      panel.grid       = element_line(color = "#222A34"),
      panel.grid.minor = element_blank(),
      text             = element_text(color = ink),
      axis.text        = element_text(color = ink),
      legend.position  = "top",
      legend.title     = element_blank(),
      plot.margin      = margin(24, 28, 18, 18)
    )
}

pal <- c("Normal week" = "#7FD18C", "Finals week" = "#75AADB")

df <- read_csv("density.csv", show_col_types = FALSE) |>
  mutate(week = factor(week, levels = names(pal)))

p <- ggplot(df, aes(x = hours, fill = week, color = week)) +
  # adjust sets the smoothing: try 0.5 or 2 and watch the shape change
  geom_density(adjust = 1, alpha = 0.45, linewidth = 1) +
  scale_fill_manual(values = pal) +
  scale_color_manual(values = pal) +
  scale_x_continuous(breaks = 2:10, limits = c(2, 10.5)) +
  scale_y_continuous(expand = expansion(mult = c(0, 0.06))) +
  labs(x = "Hours of sleep on a school night", y = "Density",
       caption = "Each curve is a smoothed histogram. The area under each curve adds up to 1. Sample values.") +
  theme_gallery() +
  theme(panel.grid.major.x = element_blank(), plot.caption = element_text(color = ink, hjust = 0))

ggsave("density.png", p, width = 9, height = 6, dpi = 200)
p
