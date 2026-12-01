# Error Bars
# Question: How do average exam scores compare across lab sections, and how sure can we be?
# Put this script and errorbars.csv in the same folder, then in RStudio choose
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

df <- read_csv("errorbars.csv", show_col_types = FALSE)

# One row per section: its average and a 95% confidence interval around it.
# The interval uses the standard error (sd / square root of n), so a small
# section or a widely spread one gets a longer bar.
summary <- df |>
  group_by(section) |>
  summarise(n = n(), mean = mean(score), sd = sd(score)) |>
  mutate(se = sd / sqrt(n),
         lo = mean - qt(0.975, df = n - 1) * se,
         hi = mean + qt(0.975, df = n - 1) * se)

# Put each section's size under its name, because n explains the bar's length
labels <- setNames(paste0(summary$section, "\nn = ", summary$n), summary$section)

p <- ggplot(summary, aes(x = section)) +
  # spread each student's dot a little sideways; seed keeps the spread the same every run
  geom_point(data = df, aes(y = score), position = position_jitter(width = 0.12, height = 0, seed = 3),
             size = 1.6, color = "#3A4656") +
  geom_errorbar(aes(ymin = lo, ymax = hi), width = 0.18, linewidth = 1.1, color = "#7FD18C") +
  geom_point(aes(y = mean), size = 4.5, color = "#7FD18C") +
  scale_x_discrete(labels = labels) +
  scale_y_continuous(limits = c(40, 100), breaks = seq(40, 100, 10)) +
  labs(x = NULL, y = "Exam score",
       caption = "Green dots: averages. Bars: 95% confidence intervals. Gray dots: students. Sample values.") +
  theme_gallery() +
  theme(panel.grid.major.x = element_blank(), plot.caption = element_text(color = ink, hjust = 0))

ggsave("errorbars.png", p, width = 9, height = 6, dpi = 200)
p
